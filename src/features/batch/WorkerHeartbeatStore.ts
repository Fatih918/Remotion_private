import { randomUUID } from "node:crypto";
import { lstat, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

export type WorkerHeartbeatStatus = "running" | "stopping" | "stopped";

export type WorkerHeartbeat = {
  workerId: string;
  processId: number;
  status: WorkerHeartbeatStatus;
  startedAt: string;
  lastHeartbeatAt: string;
  memory: {
    rssBytes: number;
    heapUsedBytes: number;
    systemFreeBytes: number;
    systemTotalBytes: number;
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isTimestamp(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function isByteCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export function parseWorkerHeartbeat(value: unknown): WorkerHeartbeat {
  if (!isRecord(value) || !isRecord(value.memory)) {
    throw new Error("Worker heartbeat file has an invalid structure.");
  }
  const { workerId, processId, status, startedAt, lastHeartbeatAt, memory } = value;
  if (typeof workerId !== "string" || !workerId.trim()) {
    throw new Error("Worker heartbeat has an invalid worker ID.");
  }
  if (!Number.isSafeInteger(processId) || Number(processId) < 1) {
    throw new Error("Worker heartbeat has an invalid process ID.");
  }
  if (status !== "running" && status !== "stopping" && status !== "stopped") {
    throw new Error("Worker heartbeat has an invalid status.");
  }
  if (!isTimestamp(startedAt) || !isTimestamp(lastHeartbeatAt)) {
    throw new Error("Worker heartbeat has invalid timestamps.");
  }
  if (
    !isByteCount(memory.rssBytes)
    || !isByteCount(memory.heapUsedBytes)
    || !isByteCount(memory.systemFreeBytes)
    || !isByteCount(memory.systemTotalBytes)
    || memory.systemFreeBytes > memory.systemTotalBytes
  ) {
    throw new Error("Worker heartbeat has invalid memory metrics.");
  }
  return {
    workerId,
    processId: Number(processId),
    status,
    startedAt,
    lastHeartbeatAt,
    memory: {
      rssBytes: memory.rssBytes,
      heapUsedBytes: memory.heapUsedBytes,
      systemFreeBytes: memory.systemFreeBytes,
      systemTotalBytes: memory.systemTotalBytes,
    },
  };
}

export class FileWorkerHeartbeatStore {
  private readonly filePath: string;

  constructor(filePath: string) {
    if (!filePath.trim()) throw new Error("Worker heartbeat file path is required.");
    this.filePath = path.resolve(filePath);
  }

  async write(heartbeat: WorkerHeartbeat): Promise<void> {
    const validated = parseWorkerHeartbeat(heartbeat);
    await mkdir(path.dirname(this.filePath), { recursive: true });

    try {
      const existing = await lstat(this.filePath);
      if (existing.isSymbolicLink() || !existing.isFile()) {
        throw new Error("Worker heartbeat target must be a regular file, not a symlink.");
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }

    const temporaryPath = `${this.filePath}.${process.pid}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporaryPath, JSON.stringify(validated), { encoding: "utf8", flag: "wx" });
      await rename(temporaryPath, this.filePath);
    } finally {
      await rm(temporaryPath, { force: true });
    }
  }

  async read(): Promise<WorkerHeartbeat | null> {
    try {
      const file = await lstat(this.filePath);
      if (file.isSymbolicLink() || !file.isFile()) {
        throw new Error("Worker heartbeat target is not a regular file.");
      }
      const raw = await readFile(this.filePath, "utf8");
      return parseWorkerHeartbeat(JSON.parse(raw) as unknown);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      if (error instanceof SyntaxError) throw new Error("Worker heartbeat file contains invalid JSON.");
      throw error;
    }
  }
}
