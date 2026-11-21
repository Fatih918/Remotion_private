const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { SqliteBatchJobQueue } = require("../.test-build/features/batch/SqliteBatchJobQueue.js");
const { FileAssetCatalogRepository } = require("../.test-build/features/assets/FileAssetCatalogRepository.js");
const { FileTemplatePresetRepository } = require("../.test-build/features/templates/FileTemplatePresetRepository.js");
const { ProductionOutputManager } = require("../.test-build/features/outputs/ProductionOutputManager.js");
const { createProductionDashboardServer } = require("../.test-build/features/dashboard/server.js");
const { FileWorkerHeartbeatStore } = require("../.test-build/features/batch/WorkerHeartbeatStore.js");

async function withDashboard(callback) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "remotion-dashboard-"));
  const queue = new SqliteBatchJobQueue(path.join(directory, "jobs.sqlite"));
  const assets = new FileAssetCatalogRepository(path.join(directory, "catalog"));
  const presets = new FileTemplatePresetRepository(path.join(directory, "templates"));
  const outputs = new ProductionOutputManager(path.join(directory, "outputs"));
  const assetInboxDirectory = path.join(directory, "inbox");
  const assetRoot = path.join(directory, "library");
  const thumbnailRoot = path.join(directory, "thumbnails");
  const workerStatusFile = path.join(directory, "worker-status.json");
  await fs.mkdir(assetInboxDirectory, { recursive: true });
  await presets.create({
    id: "marketing-vertical",
    name: "Marketing Vertical",
    compositionId: "MarketingVideo",
    format: { width: 720, height: 1280, fps: 30 },
    render: { codec: "h264", concurrency: 1 },
    style: { accentColor: "#F97316", backgroundColor: "#111827", textColor: "#FFFFFF" },
    createdAt: "2026-11-18T00:00:00.000Z",
    updatedAt: "2026-11-18T00:00:00.000Z",
  });
  const server = createProductionDashboardServer({
    queue, assets, presets, outputs, assetInboxDirectory, assetRoot, thumbnailRoot,
    workerStatusFile,
    storagePaths: [{ label: "Test volume", path: directory }],
    preflight: {
      runCommand: async (command) => {
        if (command === "ffmpeg" || command === "ffprobe") return "version";
        return JSON.stringify({ faster_whisper: true, whisper: false, pocket_tts: true, scipy: true, numpy: true });
      },
      fetch: async () => ({ ok: true, status: 200, json: async () => ({ models: [{ name: "qwen3:1.7b" }] }) }),
      fileExists: async () => true,
      pocketConfig: "pocket/config.json",
      pocketReferenceAudio: "voice/reference.wav",
    },
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    await callback({ queue, assets, presets, outputs, baseUrl, assetInboxDirectory, assetRoot, thumbnailRoot, workerStatusFile });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    queue.close();
    await fs.rm(directory, { recursive: true, force: true });
  }
}

test("lists, streams, and verifies registered production outputs", async () => {
  await withDashboard(async ({ outputs, baseUrl }) => {
    const jobId = "b3f8c9e2-1d6a-4b71-9f32-0c5e8a7d1b44";
    const sourcePath = path.join(os.tmpdir(), `remotion-output-${jobId}.mp4`);
    const videoBytes = Buffer.from("fake-mp4-content-for-range-test");
    await fs.writeFile(sourcePath, videoBytes);
    try {
      const registered = await outputs.register({
        jobId,
        presetId: "marketing-vertical",
        compositionId: "MarketingVideo",
        renderedFilePath: sourcePath,
        qcStatus: "passed",
      });

      const listing = await fetch(`${baseUrl}/api/outputs?limit=10`);
      assert.equal(listing.status, 200);
      const listed = await listing.json();
      assert.equal(listed.items.length, 1);
      assert.equal(listed.items[0].id, registered.id);

      const ranged = await fetch(`${baseUrl}/api/outputs/${jobId}/file`, {
        headers: { range: "bytes=0-3" },
      });
      assert.equal(ranged.status, 206);
      assert.equal(ranged.headers.get("content-range"), `bytes 0-3/${videoBytes.length}`);
      assert.deepEqual(Buffer.from(await ranged.arrayBuffer()), videoBytes.subarray(0, 4));

      const verified = await fetch(`${baseUrl}/api/outputs/${jobId}/verify`, { method: "POST" });
      assert.equal(verified.status, 200);
      assert.equal((await verified.json()).valid, true);
    } finally {
      await fs.rm(sourcePath, { force: true });
    }
  });
});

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

test("defers Coqui from dashboard submissions until its Indonesian setup is validated", async () => {
  await withDashboard(async ({ baseUrl }) => {
    const response = await fetch(`${baseUrl}/api/jobs`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        type: "marketing-video",
        payload: {
          presetId: "marketing-vertical",
          ttsProvider: "coqui",
          brief: {
            brandName: "Example",
            productName: "Product",
            productDescription: "Description",
            targetAudience: "Audience",
            keyFeatures: ["Feature"],
            tone: "professional",
            objective: "awareness",
          },
        },
      }),
    });
    assert.equal(response.status, 400);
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


test("lists supported presets and creates validated marketing-video jobs", async () => {
  await withDashboard(async ({ queue, baseUrl }) => {
    const presets = await fetch(`${baseUrl}/api/presets`);
    assert.equal(presets.status, 200);
    assert.equal((await presets.json()).items[0].id, "marketing-vertical");

    const response = await fetch(`${baseUrl}/api/jobs`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        type: "marketing-video",
        payload: {
          presetId: "marketing-vertical",
          assetRequirements: {
            hook: { kind: "image", category: "product", requiredTags: ["hero"] },
          },
          brief: {
            brandName: "Example Brand",
            productName: "Example Product",
            productDescription: "A useful product for daily work.",
            targetAudience: "Indonesian students",
            keyFeatures: ["Fast", "Simple"],
            tone: "friendly",
            objective: "awareness",
          },
        },
      }),
    });
    assert.equal(response.status, 201);
    const result = await response.json();
    assert.equal(result.job.type, "marketing-video");
    assert.equal(result.job.status, "queued");
    assert.equal(result.job.payload.presetId, "marketing-vertical");
    assert.equal(result.job.payload.assetRequirements.hook.category, "product");
    assert.equal(queue.count("queued"), 1);
  });
});

test("rejects invalid job payloads, incompatible presets, and cross-origin submissions", async () => {
  await withDashboard(async ({ baseUrl }) => {
    const invalidPayload = await fetch(`${baseUrl}/api/jobs`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "marketing-video", payload: { presetId: "marketing-vertical", brief: {} } }),
    });
    assert.equal(invalidPayload.status, 400);

    const invalidPreset = await fetch(`${baseUrl}/api/jobs`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        type: "marketing-video",
        payload: {
          presetId: "missing-preset",
          brief: {
            brandName: "Example",
            productName: "Product",
            productDescription: "Description",
            targetAudience: "Audience",
            keyFeatures: ["Feature"],
            tone: "professional",
            objective: "awareness",
          },
        },
      }),
    });
    assert.equal(invalidPreset.status, 400);

    const crossOrigin = await fetch(`${baseUrl}/api/jobs`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://attacker.example" },
      body: JSON.stringify({}),
    });
    assert.equal(crossOrigin.status, 400);
  });
});


test("scans and imports supported media from the configured inbox without moving the source", async () => {
  await withDashboard(async ({ assets, baseUrl, assetInboxDirectory, assetRoot }) => {
    const sourcePath = path.join(assetInboxDirectory, "sample-image.png");
    await fs.writeFile(sourcePath, Buffer.from("test-image-binary"));
    const scan = await fetch(`${baseUrl}/api/assets/inbox`);
    assert.equal(scan.status, 200);
    const scanData = await scan.json();
    assert.equal(scanData.items.length, 1);
    assert.equal(scanData.items[0].relativeSourcePath, "sample-image.png");

    const imported = await fetch(`${baseUrl}/api/assets/import`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        relativeSourcePath: "sample-image.png",
        category: "product-demo",
        tags: ["hero", "product-shot"],
        licenseStatus: "verified",
        licenseName: "Owned media",
      }),
    });
    assert.equal(imported.status, 201);
    const result = await imported.json();
    assert.equal(result.asset.category, "product-demo");
    assert.equal(result.asset.license.status, "verified");
    assert.equal(result.asset.license.name, "Owned media");
    assert.equal((await fs.stat(sourcePath)).isFile(), true);
    assert.equal((await fs.stat(path.join(assetRoot, result.asset.storagePath))).isFile(), true);
    assert.equal((await assets.getById(result.asset.id)).id, result.asset.id);

    const duplicate = await fetch(`${baseUrl}/api/assets/import`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        relativeSourcePath: "sample-image.png",
        category: "product-demo",
        tags: [],
        licenseStatus: "unknown",
      }),
    });
    assert.equal(duplicate.status, 409);
  });
});

test("asset import requires license evidence for verified records and rejects cross-origin requests", async () => {
  await withDashboard(async ({ baseUrl, assetInboxDirectory }) => {
    await fs.writeFile(path.join(assetInboxDirectory, "license-check.jpg"), Buffer.from("image"));
    const invalidLicense = await fetch(`${baseUrl}/api/assets/import`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        relativeSourcePath: "license-check.jpg",
        category: "test",
        tags: [],
        licenseStatus: "verified",
      }),
    });
    assert.equal(invalidLicense.status, 400);

    const crossOrigin = await fetch(`${baseUrl}/api/assets/import`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://attacker.example" },
      body: JSON.stringify({
        relativeSourcePath: "license-check.jpg",
        category: "test",
        tags: [],
        licenseStatus: "unknown",
      }),
    });
    assert.equal(crossOrigin.status, 400);
  });
});


test("serves only catalog-linked asset thumbnails", async () => {
  await withDashboard(async ({ assets, baseUrl, thumbnailRoot }) => {
    const id = "e81b9b50-9f5a-4f22-a7d3-7b0a9f81d5e0";
    await fs.mkdir(thumbnailRoot, { recursive: true });
    await fs.writeFile(path.join(thumbnailRoot, `${id}.jpg`), Buffer.from("thumbnail"));
    await assets.create({
      id,
      kind: "image",
      fileName: "source.png",
      storagePath: `image/${id}.png`,
      thumbnailPath: `${id}.jpg`,
      mimeType: "image/png",
      fileSizeBytes: 12,
      checksumSha256: "a".repeat(64),
      category: "test",
      tags: [],
      state: "available",
      source: { type: "uploaded" },
      license: { status: "unknown" },
      media: { width: 640, height: 480 },
      createdAt: "2026-11-18T00:00:00.000Z",
      updatedAt: "2026-11-18T00:00:00.000Z",
    });
    const response = await fetch(`${baseUrl}/api/assets/${id}/thumbnail`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "image/jpeg");
    assert.equal(await response.text(), "thumbnail");
  });
});


test("exposes manual retry for failed jobs and rejects non-failed jobs", async () => {
  await withDashboard(async ({ queue, baseUrl }) => {
    const failed = queue.enqueue({ type: "marketing-video", payload: {}, maxAttempts: 1 });
    queue.claimNext("worker-1");
    queue.fail(failed.id, "worker-1", new Error("temporary codec failure"));

    const retried = await fetch(`${baseUrl}/api/jobs/${failed.id}/retry`, { method: "POST" });
    assert.equal(retried.status, 200);
    const result = await retried.json();
    assert.equal(result.job.status, "queued");
    assert.equal(result.job.attempts, 0);

    const conflict = await fetch(`${baseUrl}/api/jobs/${failed.id}/retry`, { method: "POST" });
    assert.equal(conflict.status, 409);

    const missing = await fetch(`${baseUrl}/api/jobs/00000000-0000-4000-8000-000000000000/retry`, { method: "POST" });
    assert.equal(missing.status, 404);
  });
});


test("submits multiple marketing jobs atomically through the bulk endpoint", async () => {
  await withDashboard(async ({ queue, baseUrl }) => {
    const brief = {
      brandName: "Example Brand",
      productName: "Example Product",
      productDescription: "A useful product for daily work.",
      targetAudience: "Indonesian students",
      keyFeatures: ["Fast", "Simple"],
      tone: "friendly",
      objective: "awareness",
      language: "Indonesian",
    };
    const response = await fetch(`${baseUrl}/api/jobs/bulk`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        runAt: new Date(Date.now() + 5 * 60_000).toISOString(),
        jobs: [
          { type: "marketing-video", payload: { brief, presetId: "marketing-vertical", ttsProvider: "edge" } },
          { type: "marketing-video", payload: { brief: { ...brief, productName: "Second Product" }, presetId: "marketing-vertical", ttsProvider: "pocket" } },
        ],
      }),
    });
    assert.equal(response.status, 201);
    const result = await response.json();
    assert.equal(result.count, 2);
    assert.ok(result.items.every((job) => Date.parse(job.nextRunAt) > Date.now()));
    assert.equal(result.items.length, 2);
    assert.equal(queue.count("queued"), 2);
    assert.equal(result.items[0].payload.ttsProvider, "edge");
    assert.equal(result.items[1].payload.ttsProvider, "pocket");
  });
});

test("bulk endpoint rejects a scheduled time in the past without enqueuing jobs", async () => {
  await withDashboard(async ({ queue, baseUrl }) => {
    const brief = {
      brandName: "Example Brand",
      productName: "Example Product",
      productDescription: "A useful product for daily work.",
      targetAudience: "Indonesian students",
      keyFeatures: ["Fast"],
      tone: "friendly",
      objective: "awareness",
    };
    const response = await fetch(`${baseUrl}/api/jobs/bulk`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        runAt: new Date(Date.now() - 60_000).toISOString(),
        jobs: [{ type: "marketing-video", payload: { brief, presetId: "marketing-vertical" } }],
      }),
    });
    assert.equal(response.status, 400);
    assert.equal(queue.count(), 0);
  });
});

test("bulk endpoint validates every brief and preset before enqueuing any job", async () => {
  await withDashboard(async ({ queue, baseUrl }) => {
    const validBrief = {
      brandName: "Example Brand",
      productName: "Example Product",
      productDescription: "A useful product for daily work.",
      targetAudience: "Indonesian students",
      keyFeatures: ["Fast"],
      tone: "friendly",
      objective: "awareness",
    };
    const invalidBriefResponse = await fetch(`${baseUrl}/api/jobs/bulk`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jobs: [
          { type: "marketing-video", payload: { brief: validBrief, presetId: "marketing-vertical" } },
          { type: "marketing-video", payload: { brief: {}, presetId: "marketing-vertical" } },
        ],
      }),
    });
    assert.equal(invalidBriefResponse.status, 400);
    assert.equal(queue.count(), 0);

    const invalidPresetResponse = await fetch(`${baseUrl}/api/jobs/bulk`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jobs: [
          { type: "marketing-video", payload: { brief: validBrief, presetId: "marketing-vertical" } },
          { type: "marketing-video", payload: { brief: validBrief, presetId: "missing-preset" } },
        ],
      }),
    });
    assert.equal(invalidPresetResponse.status, 400);
    assert.equal(queue.count(), 0);
  });
});

test("bulk endpoint enforces its 50-job limit", async () => {
  await withDashboard(async ({ queue, baseUrl }) => {
    const response = await fetch(`${baseUrl}/api/jobs/bulk`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jobs: Array.from({ length: 51 }, () => ({})) }),
    });
    assert.equal(response.status, 400);
    assert.equal(queue.count(), 0);
  });
});

test("reports worker availability, active jobs, memory, and storage telemetry", async () => {
  await withDashboard(async ({ queue, baseUrl, workerStatusFile }) => {
    const idle = await fetch(`${baseUrl}/api/system/status`);
    assert.equal(idle.status, 200);
    const idleData = await idle.json();
    assert.equal(idleData.worker.status, "not-running");
    assert.equal(idleData.activeJobs.length, 0);
    assert.ok(idleData.systemMemory.totalBytes > 0);
    assert.equal(idleData.storage[0].label, "Test volume");
    assert.equal(idleData.storage[0].status, "ok");
    assert.ok(idleData.storage[0].availableBytes > 0);

    const job = queue.enqueue({ type: "marketing-video", payload: {} });
    queue.claimNext("worker-monitor-1");
    const store = new FileWorkerHeartbeatStore(workerStatusFile);
    await store.write({
      workerId: "worker-monitor-1",
      processId: process.pid,
      status: "running",
      startedAt: new Date(Date.now() - 60_000).toISOString(),
      lastHeartbeatAt: new Date().toISOString(),
      memory: {
        rssBytes: 128 * 1024 * 1024,
        heapUsedBytes: 48 * 1024 * 1024,
        systemFreeBytes: 2 * 1024 * 1024 * 1024,
        systemTotalBytes: 8 * 1024 * 1024 * 1024,
      },
    });

    const response = await fetch(`${baseUrl}/api/system/status`);
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.worker.status, "running");
    assert.equal(data.worker.heartbeat.workerId, "worker-monitor-1");
    assert.equal(data.activeJobs.length, 1);
    assert.equal(data.activeJobs[0].id, job.id);
    assert.equal(data.activeJobs[0].workerId, "worker-monitor-1");
    assert.equal(data.worker.heartbeat.memory.rssBytes, 128 * 1024 * 1024);
  });
});

test("marks an old worker heartbeat as stale and reports malformed heartbeat data", async () => {
  await withDashboard(async ({ baseUrl, workerStatusFile }) => {
    const store = new FileWorkerHeartbeatStore(workerStatusFile);
    await store.write({
      workerId: "worker-old",
      processId: process.pid,
      status: "running",
      startedAt: new Date(Date.now() - 120_000).toISOString(),
      lastHeartbeatAt: new Date(Date.now() - 60_000).toISOString(),
      memory: {
        rssBytes: 1,
        heapUsedBytes: 1,
        systemFreeBytes: 1,
        systemTotalBytes: 2,
      },
    });
    const stale = await fetch(`${baseUrl}/api/system/status`);
    assert.equal((await stale.json()).worker.status, "stale");

    await fs.writeFile(workerStatusFile, "{broken");
    const invalid = await fetch(`${baseUrl}/api/system/status`);
    const invalidData = await invalid.json();
    assert.equal(invalidData.worker.status, "unavailable");
    assert.match(invalidData.worker.error, /invalid JSON/);
  });
});


test("exposes on-demand production preflight diagnostics through the dashboard API", async () => {
  await withDashboard(async ({ baseUrl }) => {
    const response = await fetch(`${baseUrl}/api/system/preflight`);
    assert.equal(response.status, 200);
    const report = await response.json();
    assert.equal(report.status, "ready-with-warnings");
    assert.equal(report.checks.find((item) => item.id === "ollama").status, "ready");
    assert.equal(report.checks.find((item) => item.id === "whisper").status, "ready");
    assert.equal(report.checks.find((item) => item.id === "pocket-tts").status, "ready");
    assert.equal(report.checks.find((item) => item.id === "edge-tts").status, "warning");
  });
});


test("cancels a batch through the dashboard and reports cooperative active cancellation", async () => {
  await withDashboard(async ({ queue, baseUrl }) => {
    const { batch, jobs } = queue.enqueueBatch([
      { type: "marketing-video", payload: { index: 1 } },
      { type: "marketing-video", payload: { index: 2 } },
    ]);
    const active = queue.claimNext("dashboard-batch-worker");
    assert.ok(active);

    const response = await fetch(`${baseUrl}/api/batches/${batch.id}/cancel`, { method: "POST" });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.deepEqual(data.result, {
      batchId: batch.id,
      totalJobs: 2,
      cancelled: 1,
      requested: 1,
      alreadyRequested: 0,
      alreadyFinished: 0,
    });
    assert.equal(data.batch.status, "processing");
    assert.equal(data.items.find((job) => job.id === active.id).cancelRequested, true);
    assert.equal(data.items.find((job) => job.id !== active.id).status, "cancelled");

    const missing = await fetch(`${baseUrl}/api/batches/00000000-0000-4000-8000-000000000000/cancel`, { method: "POST" });
    assert.equal(missing.status, 404);
    assert.equal(jobs.length, 2);
  });
});
