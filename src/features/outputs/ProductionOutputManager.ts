import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { copyFile, lstat, mkdir, opendir, readFile, rm, writeFile, link } from "node:fs/promises";
import path from "node:path";
import { productionOutputSchema, type OutputQcStatus, type ProductionOutput } from "./contracts";

const MIME_TYPES: Record<string, ProductionOutput["mimeType"]> = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".mkv": "video/x-matroska",
};

async function checksum(filePath: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(filePath)) hash.update(chunk as Buffer);
  return hash.digest("hex");
}

async function ensureRealDirectory(directory: string): Promise<void> {
  await mkdir(directory, { recursive: true });
  const info = await lstat(directory);
  if (!info.isDirectory() || info.isSymbolicLink()) {
    throw new Error("Production output directories must be real directories.");
  }
}

export type RegisterProductionOutputInput = {
  jobId: string;
  presetId: string;
  compositionId: string;
  renderedFilePath: string;
  qcStatus?: OutputQcStatus;
};

export class ProductionOutputManager {
  private readonly root: string;
  private readonly filesDirectory: string;
  private readonly manifestsDirectory: string;

  constructor(outputRoot: string) {
    if (!outputRoot.trim()) throw new Error("Production output root is required.");
    this.root = path.resolve(outputRoot);
    this.filesDirectory = path.join(this.root, "files");
    this.manifestsDirectory = path.join(this.root, "manifests");
  }

  private async ensureDirectories(): Promise<void> {
    await ensureRealDirectory(this.root);
    await ensureRealDirectory(this.filesDirectory);
    await ensureRealDirectory(this.manifestsDirectory);
  }

  private manifestPath(id: string): string {
    const validated = productionOutputSchema.shape.id.parse(id);
    return path.join(this.manifestsDirectory, `${validated}.json`);
  }

  private async readManifest(filePath: string): Promise<ProductionOutput> {
    const info = await lstat(filePath);
    if (!info.isFile() || info.isSymbolicLink()) throw new Error("Output manifests must be regular files.");
    const record = productionOutputSchema.parse(JSON.parse(await readFile(filePath, "utf8")));
    if (path.basename(filePath) !== `${record.id}.json`) {
      throw new Error("Output manifest filename does not match its ID.");
    }
    return record;
  }

  async register(input: RegisterProductionOutputInput): Promise<ProductionOutput> {
    const jobId = productionOutputSchema.shape.jobId.parse(input.jobId);
    const presetId = productionOutputSchema.shape.presetId.parse(input.presetId);
    const compositionId = productionOutputSchema.shape.compositionId.parse(input.compositionId);
    const qcStatus = input.qcStatus ?? "not-run";
    productionOutputSchema.shape.qcStatus.parse(qcStatus);
    await this.ensureDirectories();

    // One output per job: the job UUID is also the stable output UUID.
    const manifestDestination = this.manifestPath(jobId);
    const existing = await this.getById(jobId);
    if (existing) {
      if (existing.jobId !== jobId || existing.presetId !== presetId || existing.compositionId !== compositionId) {
        throw new Error("A production output already exists for this job with different metadata.");
      }
      const verification = await this.verify(jobId);
      if (!verification.valid) throw new Error("Existing production output failed checksum verification.");
      return existing;
    }

    const sourcePath = path.resolve(input.renderedFilePath);
    const sourceInfo = await lstat(sourcePath);
    if (!sourceInfo.isFile() || sourceInfo.isSymbolicLink() || sourceInfo.size <= 0) {
      throw new Error("Rendered output must be a non-empty regular file.");
    }
    const extension = path.extname(sourcePath).toLowerCase();
    const mimeType = MIME_TYPES[extension];
    if (!mimeType) throw new Error("Rendered output extension is not supported.");

    const relativePath = `files/jobs/${jobId}${extension}`;
    const destination = path.join(this.root, ...relativePath.split("/"));
    await ensureRealDirectory(path.dirname(destination));

    // A crash can leave a file without its manifest. It is an orphan, not a
    // committed output, so a retry may replace it after validating it is regular.
    try {
      const orphanInfo = await lstat(destination);
      if (!orphanInfo.isFile() || orphanInfo.isSymbolicLink()) {
        throw new Error("Unregistered output path is not a regular file.");
      }
      await rm(destination);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }

    const temporaryOutput = `${destination}.${randomUUID()}.tmp`;
    const temporaryManifest = path.join(this.manifestsDirectory, `.${jobId}.${randomUUID()}.tmp`);
    try {
      await copyFile(sourcePath, temporaryOutput);
      const copiedInfo = await lstat(temporaryOutput);
      if (!copiedInfo.isFile() || copiedInfo.size !== sourceInfo.size || copiedInfo.size <= 0) {
        throw new Error("Copied output size does not match the rendered source.");
      }
      const sourceChecksum = await checksum(sourcePath);
      const copiedChecksum = await checksum(temporaryOutput);
      if (sourceChecksum !== copiedChecksum) throw new Error("Copied output checksum does not match the rendered source.");
      const latestSourceInfo = await lstat(sourcePath);
      if (latestSourceInfo.size !== sourceInfo.size || latestSourceInfo.mtimeMs !== sourceInfo.mtimeMs) {
        throw new Error("Rendered source changed while it was being registered.");
      }

      // link() is create-only: it cannot silently overwrite a concurrently
      // published output or manifest.
      await link(temporaryOutput, destination);
      await rm(temporaryOutput, { force: true });
      const record = productionOutputSchema.parse({
        id: jobId,
        jobId,
        presetId,
        compositionId,
        fileName: path.basename(destination),
        relativePath,
        mimeType,
        fileSizeBytes: copiedInfo.size,
        checksumSha256: copiedChecksum,
        qcStatus,
        createdAt: new Date().toISOString(),
      });
      await writeFile(temporaryManifest, `${JSON.stringify(record, null, 2)}\n`, { flag: "wx" });
      await link(temporaryManifest, manifestDestination);
      return record;
    } finally {
      await rm(temporaryOutput, { force: true });
      await rm(temporaryManifest, { force: true });
    }
  }

  async getById(id: string): Promise<ProductionOutput | null> {
    await this.ensureDirectories();
    try {
      const record = await this.readManifest(this.manifestPath(id));
      const outputPath = path.resolve(this.root, ...record.relativePath.split("/"));
      if (!outputPath.startsWith(this.root + path.sep)) throw new Error("Output path escapes the managed root.");
      return record;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async getByJobId(jobId: string): Promise<ProductionOutput | null> {
    productionOutputSchema.shape.jobId.parse(jobId);
    const outputs = await this.list({ jobId, limit: 500 });
    if (outputs.length > 1) throw new Error("Multiple production outputs exist for one job; manual reconciliation is required.");
    return outputs[0] ?? null;
  }

  async list(options: { limit?: number; offset?: number; jobId?: string } = {}): Promise<ProductionOutput[]> {
    const limit = options.limit ?? 50;
    const offset = options.offset ?? 0;
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) throw new Error("Output list limit must be between 1 and 500.");
    if (!Number.isSafeInteger(offset) || offset < 0) throw new Error("Output list offset must be non-negative.");
    if (options.jobId !== undefined) productionOutputSchema.shape.jobId.parse(options.jobId);

    await this.ensureDirectories();
    const records: ProductionOutput[] = [];
    const directory = await opendir(this.manifestsDirectory);
    for await (const entry of directory) {
      if (!entry.name.endsWith(".json")) continue;
      const record = await this.readManifest(path.join(this.manifestsDirectory, entry.name));
      if (!options.jobId || record.jobId === options.jobId) records.push(record);
    }
    return records
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id))
      .slice(offset, offset + limit);
  }

  async getFile(id: string): Promise<{ record: ProductionOutput; filePath: string }> {
    const record = await this.getById(id);
    if (!record) throw new Error(`Production output "${id}" does not exist.`);
    const filePath = path.resolve(this.root, ...record.relativePath.split("/"));
    if (!filePath.startsWith(this.root + path.sep)) throw new Error("Output path escapes the managed root.");
    const info = await lstat(filePath);
    if (!info.isFile() || info.isSymbolicLink() || info.size !== record.fileSizeBytes) {
      throw new Error("Production output file is missing, unsafe, or has an unexpected size.");
    }
    return { record, filePath };
  }

  async verify(id: string): Promise<{ valid: boolean; actualChecksum?: string }> {
    const record = await this.getById(id);
    if (!record) throw new Error(`Production output "${id}" does not exist.`);
    const outputPath = path.resolve(this.root, ...record.relativePath.split("/"));
    if (!outputPath.startsWith(this.root + path.sep)) throw new Error("Output path escapes the managed root.");
    const info = await lstat(outputPath);
    if (!info.isFile() || info.isSymbolicLink() || info.size !== record.fileSizeBytes) return { valid: false };
    const actualChecksum = await checksum(outputPath);
    return { valid: actualChecksum === record.checksumSha256, actualChecksum };
  }
}
