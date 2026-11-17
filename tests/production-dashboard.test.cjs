const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { SqliteBatchJobQueue } = require("../.test-build/features/batch/SqliteBatchJobQueue.js");
const { FileAssetCatalogRepository } = require("../.test-build/features/assets/FileAssetCatalogRepository.js");
const { createProductionDashboardServer } = require("../.test-build/features/dashboard/server.js");

async function withDashboard(callback) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "remotion-dashboard-"));
  const queue = new SqliteBatchJobQueue(path.join(directory, "jobs.sqlite"));
  const assets = new FileAssetCatalogRepository(path.join(directory, "catalog"));
  const server = createProductionDashboardServer({ queue, assets });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    await callback({ queue, assets, baseUrl });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    queue.close();
    await fs.rm(directory, { recursive: true, force: true });
  }
}

test("serves dashboard shell and health status on localhost", async () => {
  await withDashboard(async ({ baseUrl }) => {
    const health = await fetch(`${baseUrl}/api/health`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), {
      status: "ok",
      service: "remotion-production-dashboard",
    });

    const page = await fetch(baseUrl);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /Production dashboard/);
  });
});

test("exposes job overview, job logs, and cooperative cancellation", async () => {
  await withDashboard(async ({ queue, baseUrl }) => {
    const job = queue.enqueue({ type: "marketing-video", payload: { briefId: "brief-01" } });
    const overview = await fetch(`${baseUrl}/api/overview`);
    const counts = await overview.json();
    assert.equal(counts.total, 1);
    assert.equal(counts.counts.queued, 1);

    const jobs = await fetch(`${baseUrl}/api/jobs?status=queued`);
    assert.equal((await jobs.json()).items[0].id, job.id);

    const logs = await fetch(`${baseUrl}/api/jobs/${job.id}/logs`);
    assert.equal((await logs.json()).items.length, 1);

    const cancelled = await fetch(`${baseUrl}/api/jobs/${job.id}/cancel`, { method: "POST" });
    assert.equal(cancelled.status, 200);
    assert.equal((await cancelled.json()).result, "cancelled");
    assert.equal(queue.getById(job.id).status, "cancelled");
  });
});

test("validates queue and asset query filters", async () => {
  await withDashboard(async ({ baseUrl }) => {
    const badStatus = await fetch(`${baseUrl}/api/jobs?status=unknown`);
    assert.equal(badStatus.status, 400);

    const badKind = await fetch(`${baseUrl}/api/assets?kind=executable`);
    assert.equal(badKind.status, 400);

    const missingJob = await fetch(`${baseUrl}/api/jobs/00000000-0000-4000-8000-000000000000/logs`);
    assert.equal(missingJob.status, 404);
  });
});
