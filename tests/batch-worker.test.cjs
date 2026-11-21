const test = require("node:test");
const assert = require("node:assert/strict");
const { BatchWorker } = require("../.test-build/features/batch/BatchWorker.js");

function createQueue(overrides = {}) {
  const job = {
    id: "job-1", type: "render", payload: {}, status: "processing", progress: 0,
    attempts: 1, maxAttempts: 3, workerId: "worker-test", error: null,
    cancelRequested: false, createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(), startedAt: new Date().toISOString(),
    completedAt: null, nextRunAt: new Date().toISOString(), leaseExpiresAt: null,
  };
  const calls = [];
  const queue = {
    claimNext: () => overrides.noJob ? null : job,
    updateProgress: (...args) => { calls.push(["progress", ...args]); return job; },
    renewLease: (...args) => { calls.push(["renew", ...args]); return job; },
    complete: (...args) => { calls.push(["complete", ...args]); return job; },
    fail: (...args) => { calls.push(["fail", ...args]); return job; },
    markCancelled: (...args) => { calls.push(["cancelled", ...args]); return job; },
    isCancellationRequested: () => Boolean(overrides.cancelled),
    recoverExpiredJobs: () => 0,
    addLog: (...args) => calls.push(["log", ...args]),
    calls,
  };
  return queue;
}

test("worker returns false when no job is available", async () => {
  const queue = createQueue({ noJob: true });
  const worker = new BatchWorker({ queue, handlers: {}, workerId: "worker-test" });
  assert.equal(await worker.runOnce(), false);
  assert.equal(queue.calls.length, 0);
});

test("worker dispatches handler and completes the claimed job", async () => {
  const queue = createQueue();
  let receivedJobId;
  const worker = new BatchWorker({
    queue,
    workerId: "worker-test",
    handlers: {
      render: async (context) => {
        receivedJobId = context.job.id;
        context.reportProgress(50, "Halfway");
      },
    },
  });

  assert.equal(await worker.runOnce(), true);
  assert.equal(receivedJobId, "job-1");
  assert.equal(queue.calls.some(([name]) => name === "progress"), true);
  assert.equal(queue.calls.some(([name]) => name === "complete"), true);
  assert.equal(queue.calls.some(([name]) => name === "fail"), false);
});

test("worker fails jobs without a registered handler", async () => {
  const queue = createQueue();
  const worker = new BatchWorker({ queue, handlers: {}, workerId: "worker-test" });
  await worker.runOnce();
  const failure = queue.calls.find(([name]) => name === "fail");
  assert.ok(failure);
  assert.match(String(failure[3]), /No handler registered/);
});

test("worker records handler failures for queue retry policy", async () => {
  const queue = createQueue();
  const worker = new BatchWorker({
    queue,
    workerId: "worker-test",
    retryDelayMs: (attempt) => attempt * 2_000,
    handlers: { render: async () => { throw new Error("renderer crashed"); } },
  });
  await worker.runOnce();
  const failure = queue.calls.find(([name]) => name === "fail");
  assert.ok(failure);
  assert.match(String(failure[3]), /renderer crashed/);
  assert.equal(failure[4], 2_000);
});

test("worker marks a job cancelled when cancellation is requested", async () => {
  const queue = createQueue({ cancelled: true });
  const worker = new BatchWorker({
    queue,
    workerId: "worker-test",
    handlers: { render: async (context) => context.throwIfCancelled() },
  });
  await worker.runOnce();
  assert.equal(queue.calls.some(([name]) => name === "cancelled"), true);
  assert.equal(queue.calls.some(([name]) => name === "complete"), false);
});

test("worker renews its lease while a handler runs without reporting progress", async () => {
  const queue = createQueue();
  const worker = new BatchWorker({
    queue,
    workerId: "worker-test",
    leaseMs: 1_000,
    handlers: {
      render: async () => new Promise((resolve) => setTimeout(resolve, 700)),
    },
  });

  await worker.runOnce();
  assert.equal(queue.calls.some(([name]) => name === "renew"), true);
  assert.equal(queue.calls.some(([name]) => name === "complete"), true);
});

test("worker does not claim jobs when available memory is below the configured threshold", async () => {
  const queue = createQueue();
  let handlerCalled = false;
  const waits = [];
  const worker = new BatchWorker({
    queue,
    workerId: "worker-test",
    minAvailableMemoryMb: 1024,
    getAvailableMemoryBytes: () => 512 * 1024 * 1024,
    onResourceWait: (available, required) => waits.push([available, required]),
    handlers: { render: async () => { handlerCalled = true; } },
  });
  assert.equal(await worker.runOnce(), false);
  assert.equal(queue.calls.some(([name]) => name === "complete" || name === "fail"), false);
  assert.equal(handlerCalled, false);
  assert.deepEqual(waits, [[512, 1024]]);
});

test("worker resumes claiming jobs when available memory recovers", async () => {
  const queue = createQueue();
  let availableMemory = 512 * 1024 * 1024;
  let waitCount = 0;
  const worker = new BatchWorker({
    queue,
    workerId: "worker-test",
    minAvailableMemoryMb: 1024,
    getAvailableMemoryBytes: () => availableMemory,
    onResourceWait: () => { waitCount += 1; },
    handlers: { render: async () => undefined },
  });
  assert.equal(await worker.runOnce(), false);
  availableMemory = 2 * 1024 * 1024 * 1024;
  assert.equal(await worker.runOnce(), true);
  assert.equal(waitCount, 1);
  assert.equal(queue.calls.some(([name]) => name === "complete"), true);
});

test("worker validates memory threshold configuration", () => {
  const queue = createQueue();
  assert.throws(() => new BatchWorker({
    queue, handlers: {}, minAvailableMemoryMb: -1,
  }), /minimum available memory/);
});

test("worker does not claim jobs when any write volume is below the disk threshold", async () => {
  const queue = createQueue();
  let handlerCalled = false;
  const waits = [];
  const worker = new BatchWorker({
    queue,
    workerId: "worker-test",
    minAvailableDiskMb: 1024,
    diskPaths: ["H:/workspace", "D:/outputs"],
    getAvailableDiskBytes: async (path) => path.startsWith("H:")
      ? 512 * 1024 * 1024
      : 4 * 1024 * 1024 * 1024,
    onDiskSpaceWait: (...args) => waits.push(args),
    handlers: { render: async () => { handlerCalled = true; } },
  });
  assert.equal(await worker.runOnce(), false);
  assert.equal(queue.calls.length, 0);
  assert.equal(handlerCalled, false);
  assert.deepEqual(waits, [["H:/workspace", 512, 1024]]);
});

test("worker resumes after disk space recovers and reports each blocked period once", async () => {
  const queue = createQueue();
  let available = 512 * 1024 * 1024;
  let waitCount = 0;
  const worker = new BatchWorker({
    queue,
    workerId: "worker-test",
    minAvailableDiskMb: 1024,
    diskPaths: ["H:/workspace"],
    getAvailableDiskBytes: async () => available,
    onDiskSpaceWait: () => { waitCount += 1; },
    handlers: { render: async () => undefined },
  });
  assert.equal(await worker.runOnce(), false);
  assert.equal(await worker.runOnce(), false);
  assert.equal(waitCount, 1);
  available = 2 * 1024 * 1024 * 1024;
  assert.equal(await worker.runOnce(), true);
  available = 512 * 1024 * 1024;
  assert.equal(await worker.runOnce(), false);
  assert.equal(waitCount, 2);
});

test("worker validates disk threshold and paths", () => {
  const queue = createQueue();
  assert.throws(() => new BatchWorker({
    queue, handlers: {}, minAvailableDiskMb: -1,
  }), /minimum available disk space/);
  assert.throws(() => new BatchWorker({
    queue, handlers: {}, diskPaths: [" "],
  }), /disk paths/);
  assert.throws(() => new BatchWorker({
    queue, handlers: {}, minAvailableDiskMb: 100,
  }), /disk paths are required/);
});

test("worker fails closed when the disk-space probe errors", async () => {
  const queue = createQueue();
  const worker = new BatchWorker({
    queue,
    workerId: "worker-test",
    minAvailableDiskMb: 100,
    diskPaths: ["H:/workspace"],
    getAvailableDiskBytes: async () => { throw new Error("disk probe failed"); },
    handlers: { render: async () => undefined },
  });
  await assert.rejects(worker.runOnce(), /disk probe failed/);
  assert.equal(queue.calls.length, 0);
});