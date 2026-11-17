import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { SqliteBatchJobQueue, BatchJobStatus } from "../batch/SqliteBatchJobQueue";
import type { FileAssetCatalogRepository } from "../assets/FileAssetCatalogRepository";
import { BATCH_JOB_STATUSES } from "../batch/SqliteBatchJobQueue";

export type ProductionDashboardOptions = {
  queue: SqliteBatchJobQueue;
  assets: FileAssetCatalogRepository;
};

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
  const { queue, assets } = options;

  return createServer(async (request: IncomingMessage, response: ServerResponse) => {
    try {
      const url = new URL(request.url ?? "/", "http://127.0.0.1");
      const pathname = url.pathname;

      if (request.method === "GET" && pathname === "/api/health") {
        sendJson(response, 200, { status: "ok", service: "remotion-production-dashboard" });
        return;
      }

      if (request.method === "GET" && pathname === "/api/overview") {
        const counts = Object.fromEntries(
          BATCH_JOB_STATUSES.map((status) => [status, queue.list({ status, limit: 500 }).length]),
        ) as Record<BatchJobStatus, number>;
        sendJson(response, 200, {
          counts,
          total: Object.values(counts).reduce((sum, count) => sum + count, 0),
        });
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
