const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { FileWorkerHeartbeatStore, parseWorkerHeartbeat } = require("../.test-build/features/batch/WorkerHeartbeatStore.js");

function heartbeat(overrides = {}) {
  return {
    workerId: "worker-test",
    processId: process.pid,
    status: "running",
    startedAt: new Date(Date.now() - 5_000).toISOString(),
    lastHeartbeatAt: new Date().toISOString(),
    memory: {
      rssBytes: 128,
      heapUsedBytes: 64,
      systemFreeBytes: 512,
      systemTotalBytes: 1024,
    },
    ...overrides,
  };
}

test("writes and reads a validated worker heartbeat atomically", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "remotion-heartbeat-"));
  const filePath = path.join(directory, "worker-status.json");
  try {
    const store = new FileWorkerHeartbeatStore(filePath);
    await store.write(heartbeat());
    const result = await store.read();
    assert.equal(result.workerId, "worker-test");
    assert.equal(result.status, "running");
    assert.equal(result.memory.rssBytes, 128);
    assert.equal(await fs.readFile(filePath, "utf8").then((value) => JSON.parse(value).workerId), "worker-test");
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test("returns null when no worker heartbeat exists", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "remotion-heartbeat-"));
  try {
    const store = new FileWorkerHeartbeatStore(path.join(directory, "missing.json"));
    assert.equal(await store.read(), null);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test("rejects invalid heartbeat fields and unsafe heartbeat targets", async () => {
  assert.throws(() => parseWorkerHeartbeat({ ...heartbeat(), status: "unknown" }), /invalid status/);
  assert.throws(() => parseWorkerHeartbeat({
    ...heartbeat(),
    memory: { ...heartbeat().memory, systemFreeBytes: 2048 },
  }), /invalid memory metrics/);

  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "remotion-heartbeat-"));
  try {
    const target = path.join(directory, "worker-status.json");
    const linkedTarget = path.join(directory, "linked-status.json");
    await fs.writeFile(target, "do not replace");
    await fs.symlink(target, linkedTarget);
    const store = new FileWorkerHeartbeatStore(linkedTarget);
    await assert.rejects(store.write(heartbeat()), /symlink/);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
