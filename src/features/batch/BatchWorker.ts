import { freemem } from "node:os";
import { randomUUID } from "node:crypto";
import { statfs } from "node:fs/promises";
import type { BatchJob } from "./SqliteBatchJobQueue";

export type WorkerQueue = {
  claimNext(workerId: string, leaseMs?: number): BatchJob | null;
  updateProgress(id: string, workerId: string, progress: number, leaseMs?: number): BatchJob;
  renewLease(id: string, workerId: string, leaseMs?: number): BatchJob;
  complete(id: string, workerId: string): BatchJob;
  fail(id: string, workerId: string, error: unknown, retryDelayMs?: number): BatchJob;
  markCancelled(id: string, workerId: string): BatchJob;
  isCancellationRequested(id: string, workerId: string): boolean;
  recoverExpiredJobs(now?: string): number;
  addLog(jobId: string, level: "debug" | "info" | "warn" | "error", message: string): unknown;
};

export type BatchJobContext = {
  job: BatchJob;
  signal: AbortSignal;
  reportProgress(progress: number, message?: string): void;
  log(level: "debug" | "info" | "warn" | "error", message: string): void;
  throwIfCancelled(): void;
};

export type BatchJobHandler = (context: BatchJobContext) => Promise<unknown>;

export type BatchWorkerOptions = {
  queue: WorkerQueue;
  handlers: Record<string, BatchJobHandler>;
  workerId?: string;
  pollIntervalMs?: number;
  leaseMs?: number;
  retryDelayMs?: (attempt: number) => number;
  onError?: (error: unknown) => void;
  minAvailableMemoryMb?: number;
  getAvailableMemoryBytes?: () => number;
  onResourceWait?: (availableMemoryMb: number, requiredMemoryMb: number) => void;
  minAvailableDiskMb?: number;
  diskPaths?: string[];
  getAvailableDiskBytes?: (path: string) => Promise<number>;
  onDiskSpaceWait?: (path: string, availableDiskMb: number, requiredDiskMb: number) => void;
};

export class BatchWorker {
  private readonly queue: WorkerQueue;
  private readonly handlers: Record<string, BatchJobHandler>;
  private readonly workerId: string;
  private readonly pollIntervalMs: number;
  private readonly leaseMs: number;
  private readonly retryDelayMs: (attempt: number) => number;
  private readonly onError: (error: unknown) => void;
  private readonly minAvailableMemoryMb: number;
  private readonly getAvailableMemoryBytes: () => number;
  private readonly onResourceWait: (availableMemoryMb: number, requiredMemoryMb: number) => void;
  private readonly minAvailableDiskMb: number;
  private readonly diskPaths: string[];
  private readonly getAvailableDiskBytes: (path: string) => Promise<number>;
  private readonly onDiskSpaceWait: (path: string, availableDiskMb: number, requiredDiskMb: number) => void;
  private readonly diskBlockedPaths = new Set<string>();
  private resourceBlocked = false;
  private running = false;

  constructor(options: BatchWorkerOptions) {
    this.queue = options.queue;
    this.handlers = options.handlers;
    this.workerId = options.workerId ?? `worker-${randomUUID()}`;
    this.pollIntervalMs = options.pollIntervalMs ?? 1_000;
    this.leaseMs = options.leaseMs ?? 60_000;
    this.retryDelayMs = options.retryDelayMs ?? (() => 5_000);
    this.onError = options.onError ?? (() => undefined);
    this.minAvailableMemoryMb = options.minAvailableMemoryMb ?? 0;
    this.getAvailableMemoryBytes = options.getAvailableMemoryBytes ?? freemem;
    this.onResourceWait = options.onResourceWait ?? (() => undefined);
    this.minAvailableDiskMb = options.minAvailableDiskMb ?? 0;
    this.diskPaths = [...new Set(options.diskPaths ?? [])];
    this.getAvailableDiskBytes = options.getAvailableDiskBytes ?? (async (path) => {
      const filesystem = await statfs(path);
      return Number(filesystem.bavail) * Number(filesystem.bsize);
    });
    this.onDiskSpaceWait = options.onDiskSpaceWait ?? (() => undefined);

    if (!Number.isSafeInteger(this.minAvailableMemoryMb) || this.minAvailableMemoryMb < 0 || this.minAvailableMemoryMb > 1_048_576) {
      throw new Error("Batch worker minimum available memory must be an integer between 0 and 1048576 MB.");
    }
    if (!Number.isSafeInteger(this.minAvailableDiskMb) || this.minAvailableDiskMb < 0 || this.minAvailableDiskMb > 1_048_576) {
      throw new Error("Batch worker minimum available disk space must be an integer between 0 and 1048576 MB.");
    }
    if (this.diskPaths.some((path) => typeof path !== "string" || !path.trim())) {
      throw new Error("Batch worker disk paths must be non-empty strings.");
    }
    if (this.minAvailableDiskMb > 0 && this.diskPaths.length === 0) {
      throw new Error("Batch worker disk paths are required when disk-space admission is enabled.");
    }
    if (!this.workerId.trim()) throw new Error("Batch worker ID is required.");
    if (!Number.isSafeInteger(this.pollIntervalMs) || this.pollIntervalMs < 50) {
      throw new Error("Batch worker poll interval must be at least 50 milliseconds.");
    }
    if (!Number.isSafeInteger(this.leaseMs) || this.leaseMs < 1_000) {
      throw new Error("Batch worker lease must be at least 1000 milliseconds.");
    }
  }

  get id(): string {
    return this.workerId;
  }

  async runOnce(): Promise<boolean> {
    const availableMemoryBytes = this.getAvailableMemoryBytes();
    if (!Number.isFinite(availableMemoryBytes) || availableMemoryBytes < 0) {
      throw new Error("Available system memory probe returned an invalid value.");
    }
    const availableMemoryMb = Math.floor(availableMemoryBytes / (1024 * 1024));
    if (availableMemoryMb < this.minAvailableMemoryMb) {
      if (!this.resourceBlocked) this.onResourceWait(availableMemoryMb, this.minAvailableMemoryMb);
      this.resourceBlocked = true;
      return false;
    }
    this.resourceBlocked = false;

    if (this.minAvailableDiskMb > 0) {
      let diskBlocked = false;
      for (const path of this.diskPaths) {
        const availableBytes = await this.getAvailableDiskBytes(path);
        if (!Number.isFinite(availableBytes) || availableBytes < 0) {
          throw new Error(`Available disk-space probe returned an invalid value for "${path}".`);
        }
        const availableMb = Math.floor(availableBytes / (1024 * 1024));
        if (availableMb < this.minAvailableDiskMb) {
          diskBlocked = true;
          if (!this.diskBlockedPaths.has(path)) {
            this.onDiskSpaceWait(path, availableMb, this.minAvailableDiskMb);
          }
          this.diskBlockedPaths.add(path);
        } else {
          this.diskBlockedPaths.delete(path);
        }
      }
      if (diskBlocked) return false;
    }

    const job = this.queue.claimNext(this.workerId, this.leaseMs);
    if (!job) return false;

    const handler = this.handlers[job.type];
    if (!handler) {
      this.queue.fail(job.id, this.workerId, new Error(`No handler registered for job type "${job.type}".`));
      return true;
    }

    const controller = new AbortController();
    const assertOwned = () => {
      if (this.queue.isCancellationRequested(job.id, this.workerId)) {
        controller.abort();
        throw new Error("Batch job cancellation requested.");
      }
    };
    const context: BatchJobContext = {
      job,
      signal: controller.signal,
      reportProgress: (progress, message) => {
        assertOwned();
        this.queue.updateProgress(job.id, this.workerId, progress, this.leaseMs);
        if (message?.trim()) this.queue.addLog(job.id, "info", message);
      },
      log: (level, message) => {
        if (!message.trim()) throw new Error("Batch worker log message is required.");
        this.queue.addLog(job.id, level, message);
      },
      throwIfCancelled: assertOwned,
    };

    const heartbeatIntervalMs = Math.max(250, Math.floor(this.leaseMs / 3));
    const heartbeat = setInterval(() => {
      try {
        assertOwned();
        this.queue.renewLease(job.id, this.workerId, this.leaseMs);
      } catch (error) {
        controller.abort();
        this.onError(error);
      }
    }, heartbeatIntervalMs);

    try {
      this.queue.addLog(job.id, "info", `Worker "${this.workerId}" started handler "${job.type}".`);
      await handler(context);
      if (this.queue.isCancellationRequested(job.id, this.workerId)) {
        this.queue.markCancelled(job.id, this.workerId);
      } else {
        this.queue.complete(job.id, this.workerId);
      }
    } catch (error) {
      try {
        if (this.queue.isCancellationRequested(job.id, this.workerId)) {
          this.queue.markCancelled(job.id, this.workerId);
        } else {
          this.queue.fail(job.id, this.workerId, error, this.retryDelayMs(job.attempts));
        }
      } catch (queueError) {
        this.onError(queueError);
      }
      this.onError(error);
    } finally {
      clearInterval(heartbeat);
    }

    return true;
  }

  async start(): Promise<void> {
    if (this.running) throw new Error("Batch worker is already running.");
    this.running = true;
    this.queue.recoverExpiredJobs();
    while (this.running) {
      try {
        const processed = await this.runOnce();
        if (!processed && this.running) {
          await new Promise<void>((resolve) => setTimeout(resolve, this.pollIntervalMs));
        }
      } catch (error) {
        this.onError(error);
        if (this.running) await new Promise<void>((resolve) => setTimeout(resolve, this.pollIntervalMs));
      }
    }
  }

  stop(): void {
    this.running = false;
  }
}