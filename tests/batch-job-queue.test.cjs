const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { SqliteBatchJobQueue } = require("../.test-build/features/batch/SqliteBatchJobQueue.js");

async function withQueue(callback, options = {}) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "remotion-batch-"));
  const databasePath = path.join(directory, "data", "jobs.sqlite");
  let queue;
  try {
    queue = new SqliteBatchJobQueue(databasePath, options);
    await callback(queue, databasePath);
  } finally {
    queue?.close();
    await fs.rm(directory, { recursive: true, force: true });
  }
}

test("persists queued jobs and logs after the database is reopened", async () => {
  await withQueue(async (queue, databasePath) => {
    const job = queue.enqueue({ type: "render-video", payload: { briefId: "brief-1" } });
    queue.addLog(job.id, "debug", "Test log entry.");
    queue.close();

    const reopened = new SqliteBatchJobQueue(databasePath);
    try {
      const restored = reopened.getById(job.id);
      assert.equal(restored.status, "queued");
      assert.deepEqual(restored.payload, { briefId: "brief-1" });
      assert.equal(reopened.getLogs(job.id).length, 2);
    } finally {
      reopened.close();
    }
  });
});

test("claims the next due job, tracks progress, and completes it", async () => {
  await withQueue(async (queue) => {
    const job = queue.enqueue({ type: "render", payload: { output: "a.mp4" } });
    const claimed = queue.claimNext("worker-1");
    assert.equal(claimed.id, job.id);
    assert.equal(claimed.status, "processing");
    assert.equal(claimed.attempts, 1);
    assert.equal(queue.claimNext("worker-2"), null);

    const progressed = queue.updateProgress(job.id, "worker-1", 45);
    assert.equal(progressed.progress, 45);
    assert.throws(() => queue.updateProgress(job.id, "worker-2", 50), /not owned/);

    const leaseBeforeRenewal = progressed.leaseExpiresAt;
    const renewed = queue.renewLease(job.id, "worker-1", 5_000);
    assert.ok(Date.parse(renewed.leaseExpiresAt) > Date.now() + 3_000);
    assert.throws(() => queue.renewLease(job.id, "worker-2"), /not owned/);
    assert.notEqual(renewed.leaseExpiresAt, leaseBeforeRenewal);

    const completed = queue.complete(job.id, "worker-1");
    assert.equal(completed.status, "completed");
    assert.equal(completed.progress, 100);
    assert.equal(completed.completedAt !== null, true);
  });
});

test("retries failed jobs until maxAttempts is reached", async () => {
  await withQueue(async (queue) => {
    const job = queue.enqueue({ type: "transcode", payload: {}, maxAttempts: 2 });
    const firstClaim = queue.claimNext("worker-1");
    const retry = queue.fail(job.id, "worker-1", new Error("temporary failure"));
    assert.equal(retry.status, "queued");
    assert.equal(retry.attempts, 1);
    assert.match(retry.error, /temporary failure/);

    const secondClaim = queue.claimNext("worker-2");
    assert.equal(secondClaim.attempts, 2);
    const failed = queue.fail(job.id, "worker-2", "permanent failure");
    assert.equal(failed.status, "failed");
    assert.equal(failed.completedAt !== null, true);
    assert.ok(queue.getLogs(job.id).some((entry) => entry.level === "error"));
    assert.equal(firstClaim.id, job.id);
  });
});

test("cancels queued jobs and supports cooperative cancellation of processing jobs", async () => {
  await withQueue(async (queue) => {
    const queued = queue.enqueue({ type: "script", payload: {} });
    assert.equal(queue.cancel(queued.id), "cancelled");
    assert.equal(queue.getById(queued.id).status, "cancelled");

    const running = queue.enqueue({ type: "render", payload: {} });
    queue.claimNext("worker-1");
    assert.equal(queue.cancel(running.id), "requested");
    assert.equal(queue.isCancellationRequested(running.id, "worker-1"), true);
    const cancelled = queue.markCancelled(running.id, "worker-1");
    assert.equal(cancelled.status, "cancelled");
  });
});

test("completion honors a cancellation request made while the worker is running", async () => {
  await withQueue(async (queue) => {
    const job = queue.enqueue({ type: "render", payload: {} });
    queue.claimNext("worker-1");
    assert.equal(queue.cancel(job.id), "requested");
    assert.equal(queue.complete(job.id, "worker-1").status, "cancelled");
  });
});

test("recovers expired worker leases and fails jobs after retry exhaustion", async () => {
  await withQueue(async (queue) => {
    const retryable = queue.enqueue({ type: "render", payload: {}, maxAttempts: 2 });
    const exhausted = queue.enqueue({ type: "render", payload: {}, maxAttempts: 1 });
    queue.claimNext("worker-1", 1_000);
    queue.claimNext("worker-1", 1_000);

    const expiredAt = new Date(Date.now() + 2_000).toISOString();
    assert.equal(queue.recoverExpiredJobs(expiredAt), 2);
    assert.equal(queue.getById(retryable.id).status, "queued");
    assert.equal(queue.getById(exhausted.id).status, "failed");
    const recovered = queue.claimNext("worker-2", 1_000);
    assert.equal(recovered.id, retryable.id);
    assert.equal(recovered.attempts, 2);
    assert.equal(queue.claimNext("worker-3", 1_000), null);
  }, { maxConcurrent: 2 });
});

test("enforces the configured concurrency cap across queue connections", async () => {
  await withQueue(async (queue, databasePath) => {
    const otherConnection = new SqliteBatchJobQueue(databasePath, { maxConcurrent: 1 });
    try {
      queue.enqueue({ type: "render", payload: { index: 1 } });
      queue.enqueue({ type: "render", payload: { index: 2 } });
      assert.ok(queue.claimNext("worker-1"));
      assert.equal(otherConnection.claimNext("worker-2"), null);
    } finally {
      otherConnection.close();
    }
  });
});

test("validates job input, progress, pagination, and lease values", async () => {
  await withQueue(async (queue) => {
    assert.throws(() => queue.enqueue({ type: " ", payload: {} }), /type is required/);
    assert.throws(() => queue.enqueue({ type: "render", payload: {}, maxAttempts: 0 }), /maxAttempts/);
    const job = queue.enqueue({ type: "render", payload: {} });
    assert.throws(() => queue.claimNext("worker", 10), /lease/);
    queue.claimNext("worker");
    assert.throws(() => queue.updateProgress(job.id, "worker", 101), /progress/);
    assert.throws(() => queue.list({ limit: 0 }), /limit/);
  });
});


test("manually requeues a terminal failed job and resets its attempt state", async () => {
  await withQueue(async (queue) => {
    const job = queue.enqueue({ type: "render", payload: { product: "demo" }, maxAttempts: 1 });
    queue.claimNext("worker-1");
    const failed = queue.fail(job.id, "worker-1", new Error("codec mismatch"));
    assert.equal(failed.status, "failed");
    assert.equal(failed.attempts, 1);
    const retried = queue.retryFailed(job.id);
    assert.equal(retried.status, "queued");
    assert.equal(retried.attempts, 0);
    assert.equal(retried.progress, 0);
    assert.equal(retried.error, null);
    assert.equal(retried.completedAt, null);
    assert.deepEqual(retried.payload, { product: "demo" });
    assert.ok(queue.getLogs(job.id).some((entry) => /Manual retry requested/.test(entry.message)));
    const claimed = queue.claimNext("worker-2");
    assert.equal(claimed.id, job.id);
    assert.equal(claimed.attempts, 1);
  });
});

test("manual retry rejects jobs that are not failed and returns null for unknown jobs", async () => {
  await withQueue(async (queue) => {
    const queued = queue.enqueue({ type: "render", payload: {} });
    assert.throws(() => queue.retryFailed(queued.id), /Only failed jobs/);
    assert.equal(queue.retryFailed("00000000-0000-4000-8000-000000000000"), null);
  });
});


test("enqueues multiple jobs atomically and rolls back the whole batch on invalid input", async () => {
  await withQueue(async (queue) => {
    const jobs = queue.enqueueMany([
      { type: "render", payload: { index: 1 } },
      { type: "render", payload: { index: 2 } },
      { type: "render", payload: { index: 3 } },
    ]);
    assert.equal(jobs.length, 3);
    assert.equal(queue.count("queued"), 3);
    assert.deepEqual(jobs.map((job) => job.payload.index), [1, 2, 3]);

    assert.throws(() => queue.enqueueMany([
      { type: "render", payload: { index: 4 } },
      { type: " ", payload: { index: 5 } },
    ]), /type is required/);
    assert.equal(queue.count(), 3);
  });
});

test("rejects empty and oversized enqueue batches", async () => {
  await withQueue(async (queue) => {
    assert.throws(() => queue.enqueueMany([]), /between 1 and 50/);
    assert.throws(() => queue.enqueueMany(Array.from({ length: 51 }, () => ({
      type: "render", payload: {},
    }))), /between 1 and 50/);
    assert.equal(queue.count(), 0);
  });
});


test("creates a batch group atomically and reports aggregate job status", async () => {
  await withQueue(async (queue) => {
    const result = queue.enqueueBatch([
      { type: "marketing-video", payload: { index: 1 } },
      { type: "marketing-video", payload: { index: 2 } },
      { type: "marketing-video", payload: { index: 3 }, maxAttempts: 1 },
    ]);
    assert.equal(result.batch.totalJobs, 3);
    assert.equal(result.batch.status, "queued");
    assert.equal(result.jobs.every((job) => job.batchId === result.batch.id), true);
    assert.equal(queue.getBatchJobs(result.batch.id).length, 3);
    assert.equal(queue.listBatches()[0].id, result.batch.id);

    for (const _job of result.jobs) {
      const claimed = queue.claimNext("worker-1");
      assert.ok(claimed);
      if (claimed.maxAttempts === 1) {
        queue.fail(claimed.id, "worker-1", new Error("render failed"));
      } else {
        queue.complete(claimed.id, "worker-1");
      }
    }

    const summary = queue.getBatchById(result.batch.id);
    assert.equal(summary.status, "mixed");
    assert.equal(summary.statusCounts.completed, 2);
    assert.equal(summary.statusCounts.failed, 1);
    assert.equal(summary.completedJobs, 2);
    assert.equal(queue.getBatchJobs(result.batch.id).every((job) => job.batchId === result.batch.id), true);
  });
});

test("scheduled batch jobs remain queued until their run time", async () => {
  await withQueue(async (queue) => {
    const runAt = new Date(Date.now() + 5 * 60_000).toISOString();
    const { jobs } = queue.enqueueBatch([
      { type: "render", payload: { index: 1 }, runAt },
      { type: "render", payload: { index: 2 }, runAt },
    ]);

    assert.ok(jobs.every((job) => job.nextRunAt === runAt));
    assert.equal(queue.claimNext("worker-1"), null);
    assert.equal(queue.count("queued"), 2);
  });
});

test("manual retry preserves the original batch association", async () => {
  await withQueue(async (queue) => {
    const { batch, jobs } = queue.enqueueBatch([
      { type: "render", payload: {}, maxAttempts: 1 },
    ]);
    queue.claimNext("worker-1");
    queue.fail(jobs[0].id, "worker-1", new Error("temporary render failure"));
    const retried = queue.retryFailed(jobs[0].id);
    assert.equal(retried.batchId, batch.id);
    assert.equal(queue.getBatchById(batch.id).status, "queued");
  });
});


test("cancels queued jobs and requests cancellation for active jobs in a batch", async () => {
  await withQueue(async (queue) => {
    const { batch, jobs } = queue.enqueueBatch([
      { type: "render", payload: { index: 1 } },
      { type: "render", payload: { index: 2 } },
      { type: "render", payload: { index: 3 } },
    ]);
    const claimed = queue.claimNext("worker-batch-cancel");
    assert.ok(claimed);
    assert.equal(claimed.batchId, batch.id);

    const result = queue.cancelBatch(batch.id);
    assert.deepEqual(result, {
      batchId: batch.id,
      totalJobs: 3,
      cancelled: 2,
      requested: 1,
      alreadyRequested: 0,
      alreadyFinished: 0,
    });
    assert.equal(queue.getById(claimed.id).status, "processing");
    assert.equal(queue.isCancellationRequested(claimed.id, "worker-batch-cancel"), true);
    assert.equal(jobs.filter((job) => queue.getById(job.id).status === "cancelled").length, 2);

    const repeated = queue.cancelBatch(batch.id);
    assert.deepEqual(repeated, {
      batchId: batch.id,
      totalJobs: 3,
      cancelled: 0,
      requested: 0,
      alreadyRequested: 1,
      alreadyFinished: 2,
    });
    assert.equal(queue.cancelBatch("00000000-0000-4000-8000-000000000000"), null);
  });
});
