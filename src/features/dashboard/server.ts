import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { createReadStream } from "node:fs";
import { lstat, mkdir, readFile, realpath, stat, statfs } from "node:fs/promises";
import path from "node:path";
import { join, resolve } from "node:path";
import type { SqliteBatchJobQueue, BatchJobStatus } from "../batch/SqliteBatchJobQueue";
import type { FileAssetCatalogRepository } from "../assets/FileAssetCatalogRepository";
import { scanAssetDirectory } from "../assets/scanAssetDirectory";
import { importAssetFile } from "../assets/importAssetFile";
import { processAndUpdateAsset } from "../assets/processAssetRecord";
import { assetRecordSchema } from "../../schemas/asset";
import { BATCH_JOB_STATUSES } from "../batch/SqliteBatchJobQueue";
import type { FileTemplatePresetRepository } from "../templates/FileTemplatePresetRepository";
import type { ProductionOutputManager } from "../outputs/ProductionOutputManager";
import { runProductionPreflight, type ProductionPreflightOptions } from "./ProductionPreflight";
import { marketingBriefSchema } from "../../schemas/marketing-brief";
import { z } from "zod";
import { freemem, totalmem } from "node:os";
import { FileWorkerHeartbeatStore, type WorkerHeartbeat } from "../batch/WorkerHeartbeatStore";

const MAX_REQUEST_BYTES = 64 * 1024;
const MAX_BULK_REQUEST_BYTES = 512 * 1024;
const MAX_BULK_JOBS = 50;

export type ProductionDashboardOptions = {
  queue: SqliteBatchJobQueue;
  assets: FileAssetCatalogRepository;
  presets: FileTemplatePresetRepository;
  outputs: ProductionOutputManager;
  assetInboxDirectory?: string;
  assetRoot?: string;
  thumbnailRoot?: string;
  workerStatusFile?: string;
  storagePaths?: Array<{ label: string; path: string }>;
  preflight?: ProductionPreflightOptions;
};

const assetRequirementSchema = z.object({
  kind: z.enum(["image", "video"]),
  category: z.string().min(1).max(64),
  requiredTags: z.array(z.string().min(1).max(40)).max(20).default([]),
  orientation: z.enum(["landscape", "portrait", "square", "any"]).default("portrait"),
  licensePolicy: z.enum(["verified-only", "allow-unknown"]).default("verified-only"),
}).strict();

const assetRequirementsSchema = z.object({
  hook: assetRequirementSchema.optional(),
  problem: assetRequirementSchema.optional(),
  solution: assetRequirementSchema.optional(),
  benefits: assetRequirementSchema.optional(),
  callToAction: assetRequirementSchema.optional(),
}).strict();

const createMarketingJobSchema = z.object({
  type: z.literal("marketing-video"),
  payload: z.object({
    brief: marketingBriefSchema,
    presetId: z.string().min(2).max(64).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    assetRequirements: assetRequirementsSchema.optional(),
    ttsProvider: z.enum(["edge", "pocket"]).default("edge"),
  }).strict(),
  maxAttempts: z.number().int().min(1).max(5).optional(),
}).strict();

const createBulkMarketingJobsSchema = z.object({
  jobs: z.array(createMarketingJobSchema).min(1).max(MAX_BULK_JOBS),
  runAt: z.string().datetime().optional(),
}).strict().superRefine((value, context) => {
  if (value.runAt && Date.parse(value.runAt) <= Date.now()) {
    context.addIssue({ code: "custom", path: ["runAt"], message: "Scheduled time must be in the future." });
  }
});

const assetImportSchema = z.object({
  relativeSourcePath: z.string().min(1).max(512),
  category: z.string().min(1).max(64).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  tags: z.array(z.string().min(1).max(40).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)).max(30),
  licenseStatus: z.enum(["verified", "unknown", "restricted"]),
  licenseName: z.string().max(160).optional(),
  licenseUrl: z.string().url().max(2048).optional(),
  attributionText: z.string().max(500).optional(),
}).strict().superRefine((value, context) => {
  if (value.licenseStatus === "verified" && !value.licenseName?.trim()) {
    context.addIssue({ code: "custom", path: ["licenseName"], message: "A license or ownership label is required for verified assets." });
  }
});

async function readJsonBody(request: IncomingMessage, maxBytes = MAX_REQUEST_BYTES): Promise<unknown> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buffer.length;
    if (totalBytes > maxBytes) throw new Error(`Request body exceeds the ${Math.floor(maxBytes / 1024)} KB limit.`);
    chunks.push(buffer);
  }
  if (totalBytes === 0) throw new Error("Request body is required.");
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown; }
  catch { throw new Error("Request body must contain valid JSON."); }
}

function assertSameOrigin(request: IncomingMessage): void {
  const origin = request.headers.origin;
  if (!origin) return;
  const host = request.headers.host;
  if (!host) throw new Error("Request host is missing.");
  const parsedOrigin = new URL(origin);
  const parsedHost = new URL(`http://${host}`);
  if (
    parsedOrigin.protocol !== "http:" ||
    parsedOrigin.host !== parsedHost.host ||
    !["127.0.0.1", "localhost"].includes(parsedOrigin.hostname)
  ) {
    throw new Error("Cross-origin dashboard requests are not allowed.");
  }
}

function isSupportedMarketingPreset(preset: {
  compositionId: string;
  format: { width: number; height: number; fps: number };
  render: { codec: string; concurrency: number };
}): boolean {
  return preset.compositionId === "MarketingVideo"
    && preset.format.width === 720
    && preset.format.height === 1280
    && preset.format.fps === 30
    && ["h264", "h265"].includes(preset.render.codec)
    && preset.render.concurrency === 1;
}

const MIME_TYPES: Record<string, string> = {
  "/": "text/html; charset=utf-8",
  "/index.html": "text/html; charset=utf-8",
  "/app.js": "text/javascript; charset=utf-8",
  "/styles.css": "text/css; charset=utf-8",
};

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  response.end(JSON.stringify(body));
}

function sendError(response: ServerResponse, status: number, message: string): void {
  sendJson(response, status, { error: message });
}

function readQueryInteger(value: string | null, fallback: number, maximum: number): number {
  if (value === null) return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw new Error(`Query value must be an integer between 1 and ${maximum}.`);
  }
  return parsed;
}

async function findExistingDirectory(candidate: string): Promise<string> {
  let current = path.resolve(candidate);
  while (true) {
    try {
      const details = await stat(current);
      if (details.isDirectory()) return current;
      current = path.dirname(current);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      const parent = path.dirname(current);
      if (parent === current) throw error;
      current = parent;
    }
  }
}

async function serveStatic(pathname: string, response: ServerResponse): Promise<boolean> {
  const assetPath = pathname === "/" ? "/index.html" : pathname;
  const contentType = MIME_TYPES[assetPath];
  if (!contentType) return false;

  const filePath = join(resolve("public/dashboard"), assetPath.slice(1));
  try {
    const content = await readFile(filePath);
    response.writeHead(200, {
      "content-type": contentType,
      "cache-control": "no-cache",
      "x-content-type-options": "nosniff",
    });
    response.end(content);
    return true;
  } catch {
    sendError(response, 404, "Dashboard asset not found.");
    return true;
  }
}

export function createProductionDashboardServer(options: ProductionDashboardOptions): Server {
  const { queue, assets, presets, outputs } = options;
  const assetInboxDirectory = path.resolve(options.assetInboxDirectory ?? "data/assets/inbox");
  const assetRoot = path.resolve(options.assetRoot ?? "data/assets/library");
  const thumbnailRoot = path.resolve(options.thumbnailRoot ?? "public/asset-thumbnails");
  const heartbeatStore = new FileWorkerHeartbeatStore(options.workerStatusFile ?? "data/worker-status.json");
  const storagePaths = options.storagePaths ?? [];

  return createServer(async (request: IncomingMessage, response: ServerResponse) => {
    try {
      const url = new URL(request.url ?? "/", "http://127.0.0.1");
      const pathname = url.pathname;

      if (request.method === "GET" && pathname === "/api/health") {
        sendJson(response, 200, { status: "ok", service: "remotion-production-dashboard" });
        return;
      }

      if (request.method === "GET" && pathname === "/api/system/status") {
        let heartbeat: WorkerHeartbeat | null = null;
        let heartbeatError: string | null = null;
        try {
          heartbeat = await heartbeatStore.read();
        } catch (error) {
          heartbeatError = error instanceof Error ? error.message : "Worker heartbeat could not be read.";
        }
        const heartbeatAgeMs = heartbeat ? Math.max(0, Date.now() - Date.parse(heartbeat.lastHeartbeatAt)) : null;
        const workerStatus = heartbeatError
          ? "unavailable"
          : !heartbeat
            ? "not-running"
            : heartbeat.status === "stopped"
              ? "stopped"
              : heartbeatAgeMs !== null && heartbeatAgeMs > 20_000
                ? "stale"
                : heartbeat.status;
        const activeJobs = queue.list({ status: "processing", limit: 100 }).map((job) => ({
          id: job.id,
          type: job.type,
          progress: job.progress,
          workerId: job.workerId,
          startedAt: job.startedAt,
          leaseExpiresAt: job.leaseExpiresAt,
        }));
        const storage = await Promise.all(storagePaths.map(async ({ label, path: storagePath }) => {
          try {
            const checkedPath = await findExistingDirectory(storagePath);
            const filesystem = await statfs(checkedPath);
            const availableBytes = Number(filesystem.bavail) * Number(filesystem.bsize);
            const totalBytes = Number(filesystem.blocks) * Number(filesystem.bsize);
            if (!Number.isFinite(availableBytes) || !Number.isFinite(totalBytes)) {
              throw new Error("Filesystem returned invalid capacity metrics.");
            }
            return { label, path: storagePath, availableBytes, totalBytes, status: "ok" };
          } catch (error) {
            return {
              label,
              path: storagePath,
              availableBytes: null,
              totalBytes: null,
              status: "error",
              error: error instanceof Error ? error.message : "Filesystem metrics unavailable.",
            };
          }
        }));
        sendJson(response, 200, {
          checkedAt: new Date().toISOString(),
          worker: {
            status: workerStatus,
            heartbeat,
            heartbeatAgeMs,
            error: heartbeatError,
          },
          systemMemory: {
            freeBytes: freemem(),
            totalBytes: totalmem(),
          },
          activeJobs,
          storage,
        });
        return;
      }

      if (request.method === "GET" && pathname === "/api/system/preflight") {
        const report = await runProductionPreflight({
          projectRoot: process.cwd(),
          ...options.preflight,
        });
        sendJson(response, 200, report);
        return;
      }

      if (request.method === "GET" && pathname === "/api/presets") {
        const items = (await presets.list()).filter(isSupportedMarketingPreset);
        sendJson(response, 200, { items: items.map(({ id, name, description, format, render }) => ({
          id, name, description, format, render,
        })) });
        return;
      }

      if (request.method === "POST" && pathname === "/api/jobs") {
        assertSameOrigin(request);
        if (!request.headers["content-type"]?.toLowerCase().startsWith("application/json")) {
          sendError(response, 415, "Content-Type must be application/json.");
          return;
        }
        const parsed = createMarketingJobSchema.safeParse(await readJsonBody(request));
        if (!parsed.success) {
          sendJson(response, 400, {
            error: "Invalid marketing-video job payload.",
            issues: parsed.error.issues.map((issue) => ({
              path: issue.path.join("."),
              message: issue.message,
            })),
          });
          return;
        }
        const preset = await presets.getById(parsed.data.payload.presetId);
        if (!preset || !isSupportedMarketingPreset(preset)) {
          sendError(response, 400, "Selected preset is missing or incompatible with the marketing-video worker.");
          return;
        }
        const job = queue.enqueue({
          type: parsed.data.type,
          payload: parsed.data.payload,
          maxAttempts: parsed.data.maxAttempts,
        });
        sendJson(response, 201, { job });
        return;
      }

      if (request.method === "POST" && pathname === "/api/jobs/bulk") {
        assertSameOrigin(request);
        if (!request.headers["content-type"]?.toLowerCase().startsWith("application/json")) {
          sendError(response, 415, "Content-Type must be application/json.");
          return;
        }
        const parsed = createBulkMarketingJobsSchema.safeParse(
          await readJsonBody(request, MAX_BULK_REQUEST_BYTES),
        );
        if (!parsed.success) {
          sendJson(response, 400, {
            error: "Invalid bulk marketing-video request. Submit between 1 and 50 valid jobs.",
            issues: parsed.error.issues.map((issue) => ({
              path: issue.path.join("."),
              message: issue.message,
            })),
          });
          return;
        }

        const presetIds = [...new Set(parsed.data.jobs.map((job) => job.payload.presetId))];
        const presetResults = await Promise.all(presetIds.map(async (id) => ({
          id,
          preset: await presets.getById(id),
        })));
        const incompatible = presetResults.find(({ preset }) => !preset || !isSupportedMarketingPreset(preset));
        if (incompatible) {
          sendError(response, 400, `Selected preset "${incompatible.id}" is missing or incompatible with the marketing-video worker.`);
          return;
        }

        const result = queue.enqueueBatch(parsed.data.jobs.map((job) => ({
          type: job.type,
          payload: job.payload,
          maxAttempts: job.maxAttempts,
          ...(parsed.data.runAt ? { runAt: parsed.data.runAt } : {}),
        })));
        sendJson(response, 201, { batch: result.batch, items: result.jobs, count: result.jobs.length });
        return;
      }

      if (request.method === "GET" && pathname === "/api/batches") {
        sendJson(response, 200, { items: queue.listBatches(readQueryInteger(url.searchParams.get("limit"), 50, 200)) });
        return;
      }

      const batchMatch = pathname.match(/^\/api\/batches\/([0-9a-f-]{36})$/i);
      if (request.method === "GET" && batchMatch) {
        const batch = queue.getBatchById(batchMatch[1]);
        if (!batch) { sendError(response, 404, "Batch not found."); return; }
        sendJson(response, 200, { batch, items: queue.getBatchJobs(batch.id) });
        return;
      }

      const batchCancelMatch = pathname.match(/^\\/api\\/batches\\/([0-9a-f-]{36})\\/cancel$/i);
      if (request.method === "POST" && batchCancelMatch) {
        const result = queue.cancelBatch(batchCancelMatch[1]);
        if (!result) { sendError(response, 404, "Batch not found."); return; }
        sendJson(response, 200, {
          result,
          batch: queue.getBatchById(batchCancelMatch[1]),
          items: queue.getBatchJobs(batchCancelMatch[1]),
        });
        return;
      }

      if (request.method === "GET" && pathname === "/api/overview") {
        const counts = Object.fromEntries(
          BATCH_JOB_STATUSES.map((status) => [status, queue.count(status)]),
        ) as Record<BatchJobStatus, number>;
        sendJson(response, 200, { counts, total: queue.count() });
        return;
      }

      if (request.method === "GET" && pathname === "/api/jobs") {
        const rawStatus = url.searchParams.get("status");
        if (rawStatus && !(BATCH_JOB_STATUSES as readonly string[]).includes(rawStatus)) {
          sendError(response, 400, "Invalid job status filter.");
          return;
        }
        const limit = readQueryInteger(url.searchParams.get("limit"), 50, 200);
        sendJson(response, 200, {
          items: queue.list({ status: rawStatus as BatchJobStatus | undefined, limit }),
        });
        return;
      }

      const logsMatch = pathname.match(/^\/api\/jobs\/([0-9a-f-]{36})\/logs$/i);
      if (request.method === "GET" && logsMatch) {
        const job = queue.getById(logsMatch[1]);
        if (!job) {
          sendError(response, 404, "Job not found.");
          return;
        }
        sendJson(response, 200, { items: queue.getLogs(job.id, 200) });
        return;
      }

      const retryMatch = pathname.match(/^\/api\/jobs\/([0-9a-f-]{36})\/retry$/i);
      if (request.method === "POST" && retryMatch) {
        assertSameOrigin(request);
        const current = queue.getById(retryMatch[1]);
        if (!current) {
          sendError(response, 404, "Job not found.");
          return;
        }
        if (current.status !== "failed") {
          sendError(response, 409, "Only failed jobs can be manually retried.");
          return;
        }
        const job = queue.retryFailed(retryMatch[1]);
        if (!job) {
          sendError(response, 409, "Job state changed before retry could be scheduled.");
          return;
        }
        sendJson(response, 200, { job });
        return;
      }

      const cancelMatch = pathname.match(/^\/api\/jobs\/([0-9a-f-]{36})\/cancel$/i);
      if (request.method === "POST" && cancelMatch) {
        const result = queue.cancel(cancelMatch[1]);
        if (result === "not-found") {
          sendError(response, 404, "Job not found.");
          return;
        }
        sendJson(response, 200, { result, job: queue.getById(cancelMatch[1]) });
        return;
      }

      if (request.method === "GET" && pathname === "/api/outputs") {
        const limit = readQueryInteger(url.searchParams.get("limit"), 30, 100);
        const rawOffset = url.searchParams.get("offset") ?? "0";
        const offset = Number(rawOffset);
        if (!Number.isSafeInteger(offset) || offset < 0) {
          sendError(response, 400, "Output offset must be a non-negative integer.");
          return;
        }
        const items = await outputs.list({ limit: Math.min(limit + 1, 500), offset });
        sendJson(response, 200, {
          items: items.slice(0, limit),
          hasMore: items.length > limit,
        });
        return;
      }

      const outputVerifyMatch = pathname.match(/^\/api\/outputs\/([0-9a-f-]{36})\/verify$/i);
      if (request.method === "POST" && outputVerifyMatch) {
        assertSameOrigin(request);
        if (!await outputs.getById(outputVerifyMatch[1])) {
          sendError(response, 404, "Production output not found.");
          return;
        }
        const result = await outputs.verify(outputVerifyMatch[1]);
        sendJson(response, 200, result);
        return;
      }

      const outputFileMatch = pathname.match(/^\/api\/outputs\/([0-9a-f-]{36})\/file$/i);
      if (request.method === "GET" && outputFileMatch) {
        if (!await outputs.getById(outputFileMatch[1])) {
          sendError(response, 404, "Production output not found.");
          return;
        }
        const { record, filePath } = await outputs.getFile(outputFileMatch[1]);
        const fileStat = await lstat(filePath);
        const rangeHeader = request.headers.range;
        let start = 0;
        let end = fileStat.size - 1;
        let status = 200;
        if (rangeHeader) {
          const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
          if (!match || (!match[1] && !match[2])) {
            response.writeHead(416, { "content-range": `bytes */${fileStat.size}` });
            response.end();
            return;
          }
          if (match[1]) {
            start = Number(match[1]);
            end = match[2] ? Number(match[2]) : end;
          } else {
            const suffixLength = Number(match[2]);
            start = Math.max(0, fileStat.size - suffixLength);
          }
          if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end < start || start >= fileStat.size) {
            response.writeHead(416, { "content-range": `bytes */${fileStat.size}` });
            response.end();
            return;
          }
          end = Math.min(end, fileStat.size - 1);
          status = 206;
        }
        const headers: Record<string, string | number> = {
          "content-type": record.mimeType,
          "content-length": end - start + 1,
          "accept-ranges": "bytes",
          "content-disposition": `inline; filename="${record.fileName}"`,
          "cache-control": "private, no-store",
          "x-content-type-options": "nosniff",
        };
        if (status === 206) headers["content-range"] = `bytes ${start}-${end}/${fileStat.size}`;
        response.writeHead(status, headers);
        createReadStream(filePath, { start, end }).pipe(response);
        return;
      }

      if (request.method === "GET" && pathname === "/api/assets/inbox") {
        await mkdir(assetInboxDirectory, { recursive: true });
        const items = await scanAssetDirectory(assetInboxDirectory, { maxFiles: 5000 });
        sendJson(response, 200, {
          root: assetInboxDirectory,
          items: items.map(({ relativeSourcePath, fileName, kind, mimeType, fileSizeBytes, checksumSha256 }) => ({
            relativeSourcePath, fileName, kind, mimeType, fileSizeBytes, checksumSha256,
          })),
        });
        return;
      }

      if (request.method === "POST" && pathname === "/api/assets/import") {
        assertSameOrigin(request);
        if (!request.headers["content-type"]?.toLowerCase().startsWith("application/json")) {
          sendError(response, 415, "Content-Type must be application/json.");
          return;
        }
        const parsed = assetImportSchema.safeParse(await readJsonBody(request));
        if (!parsed.success) {
          sendJson(response, 400, {
            error: "Invalid asset import payload.",
            issues: parsed.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
          });
          return;
        }
        await mkdir(assetInboxDirectory, { recursive: true });
        const scannedFiles = await scanAssetDirectory(assetInboxDirectory, { maxFiles: 5000 });
        const scannedFile = scannedFiles.find((item) => item.relativeSourcePath === parsed.data.relativeSourcePath);
        if (!scannedFile) {
          sendError(response, 404, "Asset was not found in the configured import inbox. Scan again.");
          return;
        }
        const rootRealPath = await realpath(assetInboxDirectory);
        const sourceRealPath = await realpath(scannedFile.sourcePath);
        const relativeSource = path.relative(rootRealPath, sourceRealPath);
        if (!relativeSource || relativeSource === ".." || relativeSource.startsWith(`..${path.sep}`) || path.isAbsolute(relativeSource)) {
          sendError(response, 400, "Asset source resolves outside the configured import inbox.");
          return;
        }
        const duplicate = await assets.search({ checksumSha256: scannedFile.checksumSha256, limit: 1 });
        if (duplicate.total > 0) {
          sendError(response, 409, `This file is already registered as asset ${duplicate.items[0].id}.`);
          return;
        }
        await mkdir(assetRoot, { recursive: true });
        const assetRootStat = await lstat(assetRoot);
        if (!assetRootStat.isDirectory() || assetRootStat.isSymbolicLink()) {
          sendError(response, 400, "Configured ASSET_ROOT must be a real directory, not a symlink.");
          return;
        }
        const managedAssetRoot = await realpath(assetRoot);
        const imported = await importAssetFile(scannedFile, {
          assetRoot: managedAssetRoot,
          category: parsed.data.category,
          tags: parsed.data.tags,
        });
        const record = assetRecordSchema.parse({
          ...imported,
          license: {
            status: parsed.data.licenseStatus,
            ...(parsed.data.licenseName?.trim() ? { name: parsed.data.licenseName.trim() } : {}),
            ...(parsed.data.licenseUrl ? { url: parsed.data.licenseUrl } : {}),
            ...(parsed.data.attributionText?.trim() ? { attributionText: parsed.data.attributionText.trim() } : {}),
          },
        });
        const saved = await assets.create(record);
        sendJson(response, 201, { asset: saved });
        return;
      }

      const thumbnailMatch = pathname.match(/^\/api\/assets\/([0-9a-f-]{36})\/thumbnail$/i);
      if (request.method === "GET" && thumbnailMatch) {
        const asset = await assets.getById(thumbnailMatch[1]);
        if (!asset?.thumbnailPath) {
          sendError(response, 404, "Asset thumbnail not found.");
          return;
        }
        const thumbnailRootStat = await lstat(thumbnailRoot);
        if (!thumbnailRootStat.isDirectory() || thumbnailRootStat.isSymbolicLink()) {
          sendError(response, 404, "Configured thumbnail directory is missing or unsafe.");
          return;
        }
        const thumbnailDirectory = await realpath(thumbnailRoot);
        const thumbnailFile = path.resolve(thumbnailDirectory, asset.thumbnailPath);
        const relativeThumbnail = path.relative(thumbnailDirectory, thumbnailFile);
        if (!relativeThumbnail || relativeThumbnail === ".." || relativeThumbnail.startsWith(`..${path.sep}`) || path.isAbsolute(relativeThumbnail)) {
          sendError(response, 400, "Asset thumbnail path is outside the configured thumbnail directory.");
          return;
        }
        const thumbnailFileStat = await lstat(thumbnailFile);
        if (!thumbnailFileStat.isFile() || thumbnailFileStat.isSymbolicLink()) {
          sendError(response, 404, "Asset thumbnail file is missing or unsafe.");
          return;
        }
        response.writeHead(200, {
          "content-type": "image/jpeg",
          "cache-control": "private, max-age=300",
          "x-content-type-options": "nosniff",
        });
        response.end(await readFile(thumbnailFile));
        return;
      }

      const processAssetMatch = pathname.match(/^\/api\/assets\/([0-9a-f-]{36})\/process$/i);
      if (request.method === "POST" && processAssetMatch) {
        assertSameOrigin(request);
        const asset = await assets.getById(processAssetMatch[1]);
        if (!asset) {
          sendError(response, 404, "Asset not found.");
          return;
        }
        const assetRootStat = await lstat(assetRoot);
        if (!assetRootStat.isDirectory() || assetRootStat.isSymbolicLink()) {
          sendError(response, 400, "Configured ASSET_ROOT must be a real directory, not a symlink.");
          return;
        }
        const thumbnailDirectory = path.resolve(thumbnailRoot);
        await mkdir(thumbnailDirectory, { recursive: true });
        const thumbnailStat = await lstat(thumbnailDirectory);
        if (!thumbnailStat.isDirectory() || thumbnailStat.isSymbolicLink()) {
          sendError(response, 400, "Configured thumbnail directory must be a real directory, not a symlink.");
          return;
        }
        const processed = await processAndUpdateAsset(asset, assets, {
          assetRoot: await realpath(assetRoot),
          thumbnailRoot: await realpath(thumbnailDirectory),
        });
        sendJson(response, 200, { asset: processed });
        return;
      }

      if (request.method === "GET" && pathname === "/api/assets") {
        const kind = url.searchParams.get("kind") ?? undefined;
        const state = url.searchParams.get("state") ?? undefined;
        const licenseStatus = url.searchParams.get("licenseStatus") ?? undefined;
        const limit = readQueryInteger(url.searchParams.get("limit"), 50, 200);
        if (kind && !["image", "video", "audio"].includes(kind)) {
          sendError(response, 400, "Invalid asset kind filter.");
          return;
        }
        if (state && !["available", "missing", "archived", "quarantined"].includes(state)) {
          sendError(response, 400, "Invalid asset state filter.");
          return;
        }
        if (licenseStatus && !["verified", "unknown", "restricted"].includes(licenseStatus)) {
          sendError(response, 400, "Invalid asset license filter.");
          return;
        }
        const result = await assets.search({
          query: url.searchParams.get("query") ?? undefined,
          kind: kind as "image" | "video" | "audio" | undefined,
          state: state as "available" | "missing" | "archived" | "quarantined" | undefined,
          licenseStatus: licenseStatus as "verified" | "unknown" | "restricted" | undefined,
          limit,
        });
        sendJson(response, 200, result);
        return;
      }

      if (request.method === "GET" && await serveStatic(pathname, response)) return;
      sendError(response, 404, "Route not found.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unexpected dashboard error.";
      sendError(response, 400, message);
    }
  });
}
