const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { ProductionOutputManager } = require("../.test-build/features/outputs/ProductionOutputManager.js");

async function withOutput(callback) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "remotion-output-"));
  const source = path.join(root, "rendered.mp4");
  const outputRoot = path.join(root, "managed");
  await fs.writeFile(source, Buffer.from("valid fake mp4 output"));
  try { await callback({ manager: new ProductionOutputManager(outputRoot), source, outputRoot }); }
  finally { await fs.rm(root, { recursive: true, force: true }); }
}

function input(source, overrides = {}) {
  return {
    jobId: randomUUID(),
    presetId: "vertical-social",
    compositionId: "MarketingVideo",
    renderedFilePath: source,
    qcStatus: "passed",
    ...overrides,
  };
}

test("registers a rendered file, writes a manifest, and verifies its checksum", async () => {
  await withOutput(async ({ manager, source, outputRoot }) => {
    const record = await manager.register(input(source));
    assert.equal(record.mimeType, "video/mp4");
    assert.equal(record.qcStatus, "passed");
    assert.equal((await manager.getById(record.id)).checksumSha256, record.checksumSha256);
    assert.deepEqual(await manager.verify(record.id), { valid: true, actualChecksum: record.checksumSha256 });
    assert.equal((await fs.stat(path.join(outputRoot, record.relativePath))).size, record.fileSizeBytes);
  });
});

test("lists outputs deterministically and filters by job", async () => {
  await withOutput(async ({ manager, source }) => {
    const first = await manager.register(input(source));
    const secondJob = randomUUID();
    const second = await manager.register(input(source, { jobId: secondJob, presetId: "landscape-promo" }));
    assert.equal((await manager.list({ jobId: secondJob })).length, 1);
    assert.equal((await manager.list({ limit: 1 })).length, 1);
    assert.ok([first.id, second.id].includes((await manager.list())[0].id));
  });
});

test("rejects invalid job IDs, unsupported formats, and empty output files", async () => {
  await withOutput(async ({ manager, source }) => {
    await assert.rejects(manager.register(input(source, { jobId: "not-a-uuid" })));
    await assert.rejects(manager.register(input(source, { renderedFilePath: source.replace(".mp4", ".exe") })));
    const empty = source.replace(".mp4", "-empty.mp4");
    await fs.writeFile(empty, "");
    await assert.rejects(manager.register(input(empty)), /non-empty regular file/);
  });
});

test("detects output tampering after registration", async () => {
  await withOutput(async ({ manager, source, outputRoot }) => {
    const record = await manager.register(input(source));
    await fs.writeFile(path.join(outputRoot, record.relativePath), "tampered");
    assert.equal((await manager.verify(record.id)).valid, false);
  });
});

test("rejects symlinked rendered sources", async (t) => {
  await withOutput(async ({ manager, source, outputRoot }) => {
    const linked = path.join(path.dirname(source), "linked.mp4");
    try { await fs.symlink(source, linked); }
    catch (error) {
      if (error && (error.code === "EPERM" || error.code === "EACCES" || error.code === "ENOSYS")) {
        t.skip("Symlink creation is unavailable on this platform.");
        return;
      }
      throw error;
    }
    await assert.rejects(manager.register(input(linked)), /non-empty regular file/);
  });
});


test("registration is idempotent per job and returns the verified committed output", async () => {
  await withOutput(async ({ manager, source }) => {
    const jobId = randomUUID();
    const first = await manager.register(input(source, { jobId }));
    const secondSource = source.replace(".mp4", "-retry.mp4");
    await fs.writeFile(secondSource, "different retry render");
    const second = await manager.register(input(secondSource, { jobId }));
    assert.equal(second.id, jobId);
    assert.equal(second.id, first.id);
    assert.equal(second.checksumSha256, first.checksumSha256);
    assert.equal((await manager.getByJobId(jobId)).id, first.id);
    assert.equal((await manager.list({ jobId })).length, 1);
  });
});

test("registration recovers an orphaned output file left before manifest publication", async () => {
  await withOutput(async ({ manager, source, outputRoot }) => {
    const jobId = randomUUID();
    const orphanPath = path.join(outputRoot, "files", "jobs", jobId + ".mp4");
    await fs.mkdir(path.dirname(orphanPath), { recursive: true });
    await fs.writeFile(orphanPath, "orphan from a crashed registration");
    const record = await manager.register(input(source, { jobId }));
    assert.equal(record.id, jobId);
    assert.equal((await manager.verify(jobId)).valid, true);
    assert.equal((await manager.list({ jobId })).length, 1);
  });
});

test("registration rejects metadata conflicts for an already committed job", async () => {
  await withOutput(async ({ manager, source }) => {
    const jobId = randomUUID();
    await manager.register(input(source, { jobId }));
    await assert.rejects(
      manager.register(input(source, { jobId, presetId: "another-preset" })),
      /different metadata/,
    );
  });
});
