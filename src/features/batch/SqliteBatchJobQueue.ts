import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

// Node 22.13+ exposes SQLite without an additional native npm dependency.
type SqliteValue = string | number | bigint | null;
type SqliteRow = Record<string, SqliteValue>;
type SqliteStatement = {
  run(...values: SqliteValue[]): { changes: number; lastInsertRowid: number | bigint };
  get(...values: SqliteValue[]): SqliteRow | undefined;
  all(...values: SqliteValue[]): SqliteRow[];
};
type SqliteDatabase = {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
};
const loadNodeModule = createRequire(__filename);
const { DatabaseSync } = loadNodeModule("node:sqlite") as {
  DatabaseSync: new (location: string) => SqliteDatabase;
};

export const BATCH_JOB_STATUSES = [
  "queued",
  "processing",
  "completed",
  "failed",
  "cancelled",
] as const;
export type BatchJobStatus = (typeof BATCH_JOB_STATUSES)[number];
export type BatchJobLogLevel = "debug" | "info" | "warn" | "error";

export type BatchJob = {
  id: string;
  batchId: string | null;
  type: string;
  payload: unknown;
  status: BatchJobStatus;
  progress: number;
  attempts: number;
  maxAttempts: number;
  workerId: string | null;
  error: string | null;
  cancelRequested: boolean;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  completedAt: string | null;
  nextRunAt: string;
  leaseExpiresAt: string | null;
};

export type BatchGroupStatus = "queued" | "processing" | "completed" | "failed" | "cancelled" | "mixed";
export type BatchGroupSummary = { id: string; createdAt: string; totalJobs: number; status: BatchGroupStatus; statusCounts: Record<BatchJobStatus, number>; completedJobs: number; progress: number; };

export type BatchJobLog = {
  id: number;
  jobId: string;
  level: BatchJobLogLevel;
  message: string;
  createdAt: string;
};

export type EnqueueBatchJobInput = {
  type: string;
  payload: unknown;
  maxAttempts?: number;
  runAt?: string;
};

export type ListBatchJobsOptions = {
  status?: BatchJobStatus;
  limit?: number;
  offset?: number;
};

export type CancelBatchJobResult = "cancelled" | "requested" | "not-found" | "already-finished";
export type CancelBatchGroupResult = {
  batchId: string;
  totalJobs: number;
  cancelled: number;
  requested: number;
  alreadyRequested: number;
  alreadyFinished: number;
};

const DEFAULT_MAX_ATTEMPTS = 3;
const DEFAULT_LEASE_MS = 60_000;

function asString(value: SqliteValue | undefined, field: string): string {
  if (typeof value !== "string") throw new Error(`Invalid SQLite batch job field: ${field}.`);
  return value;
}

function asNullableString(value: SqliteValue | undefined): string | null {
  return typeof value === "string" ? value : null;
}

function asNumber(value: SqliteValue | undefined, field: string): number {
  if (typeof value !== "number" && typeof value !== "bigint") {
    throw new Error(`Invalid SQLite batch job numeric field: ${field}.`);
  }
  return Number(value);
}

function parseJob(row: SqliteRow): BatchJob {
  const payloadJson = asString(row.payload_json, "payload_json");
  const status = asString(row.status, "status");
  if (!(BATCH_JOB_STATUSES as readonly string[]).includes(status)) {
    throw new Error(`Unknown batch job status "${status}".`);
  }
  return {
    id: asString(row.id, "id"),
    batchId: asNullableString(row.batch_id),
    type: asString(row.job_type, "job_type"),
    payload: JSON.parse(payloadJson) as unknown,
    status: status as BatchJobStatus,
    progress: asNumber(row.progress, "progress"),
    attempts: asNumber(row.attempts, "attempts"),
    maxAttempts: asNumber(row.max_attempts, "max_attempts"),
    workerId: asNullableString(row.worker_id),
    error: asNullableString(row.error),
    cancelRequested: asNumber(row.cancel_requested, "cancel_requested") === 1,
    createdAt: asString(row.created_at, "created_at"),
    updatedAt: asString(row.updated_at, "updated_at"),
    startedAt: asNullableString(row.started_at),
    completedAt: asNullableString(row.completed_at),
    nextRunAt: asString(row.next_run_at, "next_run_at"),
    leaseExpiresAt: asNullableString(row.lease_expires_at),
  };
}

export class SqliteBatchJobQueue {
  private readonly database: SqliteDatabase;
  private readonly maxConcurrent: number;
  private closed = false;

  constructor(databasePath: string, options: { maxConcurrent?: number } = {}) {
    if (!databasePath.trim()) throw new Error("Batch job database path is required.");
    this.maxConcurrent = options.maxConcurrent ?? 1;
    if (!Number.isSafeInteger(this.maxConcurrent) || this.maxConcurrent < 1 || this.maxConcurrent > 16) {
      throw new Error("Batch job maxConcurrent must be an integer between 1 and 16.");
    }
    const resolvedPath = path.resolve(databasePath);
    mkdirSync(path.dirname(resolvedPath), { recursive: true });
    this.database = new DatabaseSync(resolvedPath);
    this.database.exec("PRAGMA journal_mode = WAL;");
    this.database.exec("PRAGMA foreign_keys = ON;");
    this.database.exec("PRAGMA busy_timeout = 5000;");
    this.database.exec(`
      CREATE TABLE IF NOT EXISTS batch_groups (
        id TEXT PRIMARY KEY,
        created_at TEXT NOT NULL,
        total_jobs INTEGER NOT NULL CHECK(total_jobs BETWEEN 1 AND 50)
      );
      CREATE TABLE IF NOT EXISTS batch_jobs (
        id TEXT PRIMARY KEY,
        job_type TEXT NOT NULL CHECK(length(trim(job_type)) > 0),
        payload_json TEXT NOT NULL CHECK(json_valid(payload_json)),
        status TEXT NOT NULL CHECK(status IN ('queued', 'processing', 'completed', 'failed', 'cancelled')),
        progress INTEGER NOT NULL DEFAULT 0 CHECK(progress BETWEEN 0 AND 100),
        attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts >= 0),
        max_attempts INTEGER NOT NULL CHECK(max_attempts >= 1),
        worker_id TEXT,
        error TEXT,
        cancel_requested INTEGER NOT NULL DEFAULT 0 CHECK(cancel_requested IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        started_at TEXT,
        completed_at TEXT,
        next_run_at TEXT NOT NULL,
        lease_expires_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_batch_jobs_claim
        ON batch_jobs(status, next_run_at, created_at);
      CREATE INDEX IF NOT EXISTS idx_batch_jobs_status_updated
        ON batch_jobs(status, updated_at);
      CREATE TABLE IF NOT EXISTS batch_job_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        job_id TEXT NOT NULL REFERENCES batch_jobs(id) ON DELETE CASCADE,
        level TEXT NOT NULL CHECK(level IN ('debug', 'info', 'warn', 'error')),
        message TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_batch_job_logs_job
        ON batch_job_logs(job_id, id);
      CREATE TABLE IF NOT EXISTS batch_queue_settings (
        singleton_id INTEGER PRIMARY KEY CHECK(singleton_id = 1),
        max_concurrent INTEGER NOT NULL CHECK(max_concurrent BETWEEN 1 AND 16)
      );
    `);
    const jobColumns = this.database.prepare("PRAGMA table_info(batch_jobs)").all();
    if (!jobColumns.some((column) => column.name === "batch_id")) this.database.exec("ALTER TABLE batch_jobs ADD COLUMN batch_id TEXT;");
    this.database.exec("CREATE INDEX IF NOT EXISTS idx_batch_jobs_batch ON batch_jobs(batch_id, created_at, id);");
    this.database.prepare(`
      INSERT OR IGNORE INTO batch_queue_settings (singleton_id, max_concurrent) VALUES (1, ?)
    `).run(this.maxConcurrent);
    const settings = this.database.prepare(
      "SELECT max_concurrent FROM batch_queue_settings WHERE singleton_id = 1",
    ).get();
    if (!settings || asNumber(settings.max_concurrent, "max_concurrent") !== this.maxConcurrent) {
      this.database.close();
      throw new Error("Batch job maxConcurrent does not match the value stored for this database.");
    }
  }

  enqueue(input: EnqueueBatchJobInput): BatchJob {
    return this.enqueueMany([input])[0]!;
  }

  enqueueMany(inputs: EnqueueBatchJobInput[]): BatchJob[] {
    if (!Array.isArray(inputs) || inputs.length < 1 || inputs.length > 50) {
      throw new Error("Batch enqueue must contain between 1 and 50 jobs.");
    }
    const prepared = inputs.map((input) => {
      if (!input.type.trim()) throw new Error("Batch job type is required.");
      const maxAttempts = input.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
      if (!Number.isSafeInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 20) {
        throw new Error("Batch job maxAttempts must be an integer between 1 and 20.");
      }
      const now = new Date().toISOString();
      const runAt = input.runAt ?? now;
      if (!Number.isFinite(Date.parse(runAt))) throw new Error("Batch job runAt must be a valid date.");
      const payloadJson = JSON.stringify(input.payload);
      if (payloadJson === undefined) throw new Error("Batch job payload must be JSON serializable.");
      return { id: randomUUID(), type: input.type.trim(), payloadJson, maxAttempts, now, runAt: new Date(runAt).toISOString() };
    });

    this.database.exec("BEGIN IMMEDIATE;");
    try {
      const insert = this.database.prepare(`
        INSERT INTO batch_jobs (
          id, job_type, payload_json, status, progress, attempts, max_attempts,
          created_at, updated_at, next_run_at
        ) VALUES (?, ?, ?, 'queued', 0, 0, ?, ?, ?, ?)
      `);
      for (const job of prepared) {
        insert.run(job.id, job.type, job.payloadJson, job.maxAttempts, job.now, job.now, job.runAt);
        this.addLog(job.id, "info", "Job queued.");
      }
      this.database.exec("COMMIT;");
    } catch (error) {
      this.database.exec("ROLLBACK;");
      throw error;
    }
    return prepared.map(({ id }) => this.getById(id)!);
  }

  enqueueBatch(inputs: EnqueueBatchJobInput[]): { batch: BatchGroupSummary; jobs: BatchJob[] } {
    if (!Array.isArray(inputs) || inputs.length < 1 || inputs.length > 50) throw new Error("Batch enqueue must contain between 1 and 50 jobs.");
    const prepared = inputs.map((input) => {
      if (!input.type.trim()) throw new Error("Batch job type is required.");
      const maxAttempts = input.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
      if (!Number.isSafeInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 20) throw new Error("Batch job maxAttempts must be an integer between 1 and 20.");
      const now = new Date().toISOString(); const runAt = input.runAt ?? now;
      if (!Number.isFinite(Date.parse(runAt))) throw new Error("Batch job runAt must be a valid date.");
      const payloadJson = JSON.stringify(input.payload); if (payloadJson === undefined) throw new Error("Batch job payload must be JSON serializable.");
      return { id: randomUUID(), type: input.type.trim(), payloadJson, maxAttempts, now, runAt: new Date(runAt).toISOString() };
    });
    const batchId = randomUUID(); const createdAt = new Date().toISOString(); this.database.exec("BEGIN IMMEDIATE;");
    try {
      this.database.prepare("INSERT INTO batch_groups (id, created_at, total_jobs) VALUES (?, ?, ?)").run(batchId, createdAt, prepared.length);
      const insert = this.database.prepare(`INSERT INTO batch_jobs (id, batch_id, job_type, payload_json, status, progress, attempts, max_attempts, created_at, updated_at, next_run_at) VALUES (?, ?, ?, ?, 'queued', 0, 0, ?, ?, ?, ?)`);
      for (const job of prepared) { insert.run(job.id, batchId, job.type, job.payloadJson, job.maxAttempts, job.now, job.now, job.runAt); this.addLog(job.id,"info",`Job queued in batch "${batchId}".`); }
      this.database.exec("COMMIT;");
    } catch(error) { this.database.exec("ROLLBACK;"); throw error; }
    return { batch:this.getBatchById(batchId)!, jobs:prepared.map(({id})=>this.getById(id)!) };
  }

  getBatchById(id: string): BatchGroupSummary | null {
    const group=this.database.prepare("SELECT id, created_at, total_jobs FROM batch_groups WHERE id = ?").get(id); if(!group)return null;
    const rows=this.database.prepare("SELECT status, COUNT(*) AS count FROM batch_jobs WHERE batch_id = ? GROUP BY status").all(id);
    const statusCounts=Object.fromEntries(BATCH_JOB_STATUSES.map(status=>[status,0])) as Record<BatchJobStatus,number>;
    for(const row of rows)statusCounts[asString(row.status,"batch.status") as BatchJobStatus]=asNumber(row.count,"batch.status_count");
    const totalJobs=asNumber(group.total_jobs,"batch.total_jobs");
    const p=this.database.prepare("SELECT COALESCE(AVG(progress),0) AS progress FROM batch_jobs WHERE batch_id = ?").get(id);
    const terminal=statusCounts.completed+statusCounts.failed+statusCounts.cancelled;
    const terminalKinds=[statusCounts.completed,statusCounts.failed,statusCounts.cancelled].filter(count=>count>0).length;
    const status:BatchGroupStatus=terminal<totalJobs?(statusCounts.processing>0?"processing":"queued"):terminalKinds>1?"mixed":statusCounts.failed>0?"failed":statusCounts.cancelled>0?"cancelled":"completed";
    return {id:asString(group.id,"batch.id"),createdAt:asString(group.created_at,"batch.created_at"),totalJobs,status,statusCounts,completedJobs:statusCounts.completed,progress:Math.round(asNumber(p?.progress,"batch.progress"))};
  }

  listBatches(limit=50):BatchGroupSummary[]{
    if(!Number.isSafeInteger(limit)||limit<1||limit>200)throw new Error("Batch list limit must be between 1 and 200.");
    return this.database.prepare("SELECT id FROM batch_groups ORDER BY created_at DESC,id DESC LIMIT ?").all(limit).map(row=>this.getBatchById(asString(row.id,"batch.id"))!).filter(Boolean);
  }

  getBatchJobs(batchId:string):BatchJob[]{return this.database.prepare("SELECT * FROM batch_jobs WHERE batch_id = ? ORDER BY created_at,id").all(batchId).map(parseJob);}

  cancelBatch(batchId: string): CancelBatchGroupResult | null {
    const group = this.database.prepare("SELECT id, total_jobs FROM batch_groups WHERE id = ?").get(batchId);
    if (!group) return null;

    const now = new Date().toISOString();
    this.database.exec("BEGIN IMMEDIATE;");
    try {
      const jobs = this.database.prepare(
        "SELECT id, status, cancel_requested FROM batch_jobs WHERE batch_id = ? ORDER BY created_at, id",
      ).all(batchId);

      const queued = this.database.prepare(`
        UPDATE batch_jobs
        SET status = 'cancelled', completed_at = ?, updated_at = ?
        WHERE batch_id = ? AND status = 'queued'
      `).run(now, now, batchId).changes;
      const processing = this.database.prepare(`
        UPDATE batch_jobs
        SET cancel_requested = 1, updated_at = ?
        WHERE batch_id = ? AND status = 'processing' AND cancel_requested = 0
      `).run(now, batchId).changes;

      for (const job of jobs) {
        const id = asString(job.id, "batch.job.id");
        const status = asString(job.status, "batch.job.status");
        const cancelRequested = asNumber(job.cancel_requested, "batch.job.cancel_requested") === 1;
        if (status === "queued") this.addLog(id, "warn", "Job cancelled as part of batch cancellation.");
        else if (status === "processing" && !cancelRequested) {
          this.addLog(id, "warn", "Batch cancellation requested; worker must stop cooperatively.");
        }
      }

      this.database.exec("COMMIT;");
      const alreadyRequested = jobs.filter((job) =>
        job.status === "processing" && asNumber(job.cancel_requested, "batch.job.cancel_requested") === 1,
      ).length;
      const alreadyFinished = jobs.filter((job) =>
        ["completed", "failed", "cancelled"].includes(asString(job.status, "batch.job.status")),
      ).length;

      return {
        batchId,
        totalJobs: asNumber(group.total_jobs, "batch.total_jobs"),
        cancelled: queued,
        requested: processing,
        alreadyRequested,
        alreadyFinished,
      };
    } catch (error) {
      this.database.exec("ROLLBACK;");
      throw error;
    }
  }

  getById(id: string): BatchJob | null {
    const row = this.database.prepare("SELECT * FROM batch_jobs WHERE id = ?").get(id);
    return row ? parseJob(row) : null;
  }

  list(options: ListBatchJobsOptions = {}): BatchJob[] {
    const limit = options.limit ?? 50;
    const offset = options.offset ?? 0;
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) {
      throw new Error("Batch job list limit must be an integer between 1 and 500.");
    }
    if (!Number.isSafeInteger(offset) || offset < 0) {
      throw new Error("Batch job list offset must be a non-negative integer.");
    }
    if (options.status && !(BATCH_JOB_STATUSES as readonly string[]).includes(options.status)) {
      throw new Error("Invalid batch job status filter.");
    }
    const rows = options.status
      ? this.database.prepare("SELECT * FROM batch_jobs WHERE status = ? ORDER BY created_at DESC, id LIMIT ? OFFSET ?")
          .all(options.status, limit, offset)
      : this.database.prepare("SELECT * FROM batch_jobs ORDER BY created_at DESC, id LIMIT ? OFFSET ?")
          .all(limit, offset);
    return rows.map(parseJob);
  }

  count(status?: BatchJobStatus): number {
    if (status && !(BATCH_JOB_STATUSES as readonly string[]).includes(status)) {
      throw new Error("Invalid batch job status filter.");
    }
    const row = status
      ? this.database.prepare("SELECT COUNT(*) AS count FROM batch_jobs WHERE status = ?").get(status)
      : this.database.prepare("SELECT COUNT(*) AS count FROM batch_jobs").get();
    return asNumber(row?.count, "job_count");
  }

  claimNext(workerId: string, leaseMs = DEFAULT_LEASE_MS): BatchJob | null {
    if (!workerId.trim()) throw new Error("Batch job worker ID is required.");
    if (!Number.isSafeInteger(leaseMs) || leaseMs < 1_000) {
      throw new Error("Batch job lease must be at least 1000 milliseconds.");
    }
    const now = new Date();
    const nowIso = now.toISOString();
    const leaseExpiresAt = new Date(now.getTime() + leaseMs).toISOString();
    this.database.exec("BEGIN IMMEDIATE;");
    try {
      const active = this.database.prepare("SELECT COUNT(*) AS count FROM batch_jobs WHERE status = 'processing'").get();
      if (active && asNumber(active.count, "processing_count") >= this.maxConcurrent) {
        this.database.exec("COMMIT;");
        return null;
      }
      const candidate = this.database.prepare(`
        SELECT id FROM batch_jobs
        WHERE status = 'queued' AND next_run_at <= ? AND cancel_requested = 0
        ORDER BY next_run_at, created_at, id LIMIT 1
      `).get(nowIso);
      if (!candidate) {
        this.database.exec("COMMIT;");
        return null;
      }
      const id = asString(candidate.id, "id");
      this.database.prepare(`
        UPDATE batch_jobs
        SET status = 'processing', attempts = attempts + 1, worker_id = ?,
            started_at = COALESCE(started_at, ?), lease_expires_at = ?, updated_at = ?
        WHERE id = ? AND status = 'queued'
      `).run(workerId, nowIso, leaseExpiresAt, nowIso, id);
      const row = this.database.prepare("SELECT * FROM batch_jobs WHERE id = ?").get(id);
      this.database.exec("COMMIT;");
      if (!row) return null;
      this.addLog(id, "info", `Job claimed by worker "${workerId}".`);
      return parseJob(row);
    } catch (error) {
      this.database.exec("ROLLBACK;");
      throw error;
    }
  }

  updateProgress(id: string, workerId: string, progress: number, leaseMs = DEFAULT_LEASE_MS): BatchJob {
    if (!Number.isSafeInteger(progress) || progress < 0 || progress > 100) {
      throw new Error("Batch job progress must be an integer between 0 and 100.");
    }
    if (!Number.isSafeInteger(leaseMs) || leaseMs < 1_000) {
      throw new Error("Batch job lease must be at least 1000 milliseconds.");
    }
    const now = new Date();
    const result = this.database.prepare(`
      UPDATE batch_jobs SET progress = ?, lease_expires_at = ?, updated_at = ?
      WHERE id = ? AND status = 'processing' AND worker_id = ?
    `).run(progress, new Date(now.getTime() + leaseMs).toISOString(), now.toISOString(), id, workerId);
    if (result.changes !== 1) throw new Error("Batch job is not owned by this worker or is no longer processing.");
    return this.getById(id)!;
  }

  renewLease(id: string, workerId: string, leaseMs = DEFAULT_LEASE_MS): BatchJob {
    if (!Number.isSafeInteger(leaseMs) || leaseMs < 1_000) {
      throw new Error("Batch job lease must be at least 1000 milliseconds.");
    }
    const now = new Date();
    const result = this.database.prepare(`
      UPDATE batch_jobs SET lease_expires_at = ?, updated_at = ?
      WHERE id = ? AND status = 'processing' AND worker_id = ?
    `).run(new Date(now.getTime() + leaseMs).toISOString(), now.toISOString(), id, workerId);
    if (result.changes !== 1) throw new Error("Batch job is not owned by this worker or is no longer processing.");
    return this.getById(id)!;
  }

  complete(id: string, workerId: string): BatchJob {
    const now = new Date().toISOString();
    const result = this.database.prepare(`
      UPDATE batch_jobs
      SET status = CASE WHEN cancel_requested = 1 THEN 'cancelled' ELSE 'completed' END,
          progress = CASE WHEN cancel_requested = 1 THEN progress ELSE 100 END,
          completed_at = ?, updated_at = ?, worker_id = NULL, lease_expires_at = NULL
      WHERE id = ? AND status = 'processing' AND worker_id = ?
    `).run(now, now, id, workerId);
    if (result.changes !== 1) throw new Error("Batch job is not owned by this worker or is no longer processing.");
    const job = this.getById(id)!;
    this.addLog(id, job.status === "cancelled" ? "warn" : "info", job.status === "cancelled" ? "Job cancelled after worker completion." : "Job completed.");
    return job;
  }

  fail(id: string, workerId: string, error: unknown, retryDelayMs = 0): BatchJob {
    if (!Number.isSafeInteger(retryDelayMs) || retryDelayMs < 0) {
      throw new Error("Batch job retry delay must be a non-negative integer.");
    }
    const current = this.getById(id);
    if (!current || current.status !== "processing" || current.workerId !== workerId) {
      throw new Error("Batch job is not owned by this worker or is no longer processing.");
    }
    const message = error instanceof Error ? error.message : String(error);
    const retry = current.attempts < current.maxAttempts && !current.cancelRequested;
    const now = new Date();
    const nowIso = now.toISOString();
    this.database.prepare(`
      UPDATE batch_jobs
      SET status = ?, error = ?, next_run_at = ?, completed_at = ?,
          updated_at = ?, worker_id = NULL, lease_expires_at = NULL
      WHERE id = ? AND status = 'processing' AND worker_id = ?
    `).run(
      current.cancelRequested ? "cancelled" : retry ? "queued" : "failed",
      message,
      new Date(now.getTime() + retryDelayMs).toISOString(),
      retry && !current.cancelRequested ? null : nowIso,
      nowIso,
      id,
      workerId,
    );
    this.addLog(id, "error", `Job failed: ${message}`);
    if (retry && !current.cancelRequested) this.addLog(id, "warn", `Retry scheduled (attempt ${current.attempts} of ${current.maxAttempts}).`);
    return this.getById(id)!;
  }

  retryFailed(id: string): BatchJob | null {
    const current = this.getById(id);
    if (!current) return null;
    if (current.status !== "failed") {
      throw new Error("Only failed jobs can be manually retried.");
    }
    const now = new Date().toISOString();
    const result = this.database.prepare(`
      UPDATE batch_jobs
      SET status = 'queued', progress = 0, attempts = 0, worker_id = NULL,
          error = NULL, cancel_requested = 0, created_at = ?, updated_at = ?,
          started_at = NULL, completed_at = NULL, next_run_at = ?, lease_expires_at = NULL
      WHERE id = ? AND status = 'failed'
    `).run(now, now, now, id);
    if (result.changes !== 1) return null;
    this.addLog(id, "warn", "Manual retry requested; attempt counter reset.");
    return this.getById(id);
  }

  cancel(id: string): CancelBatchJobResult {
    const job = this.getById(id);
    if (!job) return "not-found";
    if (["completed", "failed", "cancelled"].includes(job.status)) return "already-finished";
    const now = new Date().toISOString();
    if (job.status === "queued") {
      const result = this.database.prepare(`
        UPDATE batch_jobs SET status = 'cancelled', completed_at = ?, updated_at = ?
        WHERE id = ? AND status = 'queued'
      `).run(now, now, id);
      if (result.changes === 1) {
        this.addLog(id, "warn", "Queued job cancelled.");
        return "cancelled";
      }
    }
    const request = this.database.prepare(`
      UPDATE batch_jobs SET cancel_requested = 1, updated_at = ?
      WHERE id = ? AND status = 'processing'
    `).run(now, id);
    if (request.changes === 1) {
      this.addLog(id, "warn", "Cancellation requested; worker must stop cooperatively.");
      return "requested";
    }
    const latest = this.getById(id);
    if (!latest) return "not-found";
    return ["completed", "failed", "cancelled"].includes(latest.status) ? "already-finished" : "not-found";
  }

  isCancellationRequested(id: string, workerId: string): boolean {
    const row = this.database.prepare(`
      SELECT cancel_requested FROM batch_jobs
      WHERE id = ? AND status = 'processing' AND worker_id = ?
    `).get(id, workerId);
    return row ? asNumber(row.cancel_requested, "cancel_requested") === 1 : true;
  }

  markCancelled(id: string, workerId: string): BatchJob {
    const now = new Date().toISOString();
    const result = this.database.prepare(`
      UPDATE batch_jobs SET status = 'cancelled', completed_at = ?, updated_at = ?,
        worker_id = NULL, lease_expires_at = NULL
      WHERE id = ? AND status = 'processing' AND worker_id = ?
    `).run(now, now, id, workerId);
    if (result.changes !== 1) throw new Error("Batch job is not owned by this worker or is no longer processing.");
    this.addLog(id, "warn", "Job cancelled by worker.");
    return this.getById(id)!;
  }

  recoverExpiredJobs(now = new Date().toISOString()): number {
    if (!Number.isFinite(Date.parse(now))) throw new Error("Recovery timestamp must be a valid date.");
    const recoveryTime = new Date().toISOString();
    const rows = this.database.prepare(`
      SELECT id, attempts, max_attempts, cancel_requested FROM batch_jobs
      WHERE status = 'processing' AND lease_expires_at IS NOT NULL AND lease_expires_at <= ?
    `).all(new Date(now).toISOString());
    for (const row of rows) {
      const id = asString(row.id, "id");
      const attempts = asNumber(row.attempts, "attempts");
      const maxAttempts = asNumber(row.max_attempts, "max_attempts");
      const cancelRequested = asNumber(row.cancel_requested, "cancel_requested") === 1;
      const retry = attempts < maxAttempts && !cancelRequested;
      this.database.prepare(`
        UPDATE batch_jobs SET status = ?, worker_id = NULL, lease_expires_at = NULL,
          error = 'Worker lease expired before job completion.',
          next_run_at = ?, completed_at = ?, updated_at = ?
        WHERE id = ? AND status = 'processing'
      `).run(
        cancelRequested ? "cancelled" : retry ? "queued" : "failed",
        recoveryTime,
        retry ? null : recoveryTime,
        recoveryTime,
        id,
      );
      this.addLog(id, "warn", cancelRequested ? "Expired worker lease closed a cancellation request." : retry ? "Expired worker lease recovered; job re-queued." : "Expired worker lease exhausted retries; job failed.");
    }
    return rows.length;
  }

  addLog(jobId: string, level: BatchJobLogLevel, message: string): BatchJobLog {
    if (!message.trim()) throw new Error("Batch job log message is required.");
    const createdAt = new Date().toISOString();
    const result = this.database.prepare(`
      INSERT INTO batch_job_logs (job_id, level, message, created_at) VALUES (?, ?, ?, ?)
    `).run(jobId, level, message, createdAt);
    return {
      id: Number(result.lastInsertRowid),
      jobId,
      level,
      message,
      createdAt,
    };
  }

  getLogs(jobId: string, limit = 100): BatchJobLog[] {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1_000) {
      throw new Error("Batch job log limit must be an integer between 1 and 1000.");
    }
    return this.database.prepare(`
      SELECT id, job_id, level, message, created_at FROM batch_job_logs
      WHERE job_id = ? ORDER BY id LIMIT ?
    `).all(jobId, limit).map((row) => ({
      id: asNumber(row.id, "log.id"),
      jobId: asString(row.job_id, "log.job_id"),
      level: asString(row.level, "log.level") as BatchJobLogLevel,
      message: asString(row.message, "log.message"),
      createdAt: asString(row.created_at, "log.created_at"),
    }));
  }

  close(): void {
    if (this.closed) return;
    this.database.close();
    this.closed = true;
  }
}
