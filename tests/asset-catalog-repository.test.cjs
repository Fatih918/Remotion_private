const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { FileAssetCatalogRepository } = require("../.test-build/features/assets/FileAssetCatalogRepository.js");

const baseAsset = {
  id: "b4aaf8e0-6f2d-4e54-8d5b-cd18cb0f46e0",
  kind: "video",
  fileName: "city-b-roll.mp4",
  storagePath: "video/city-b-roll.mp4",
  mimeType: "video/mp4",
  fileSizeBytes: 1024,
  checksumSha256: "a".repeat(64),
  category: "lifestyle",
  tags: ["city", "b-roll"],
  state: "available",
  source: { type: "uploaded" },
  license: { status: "unknown" },
  media: { width: 1920, height: 1080, durationSeconds: 12.5 },
  createdAt: "2026-11-16T10:00:00.000Z",
  updatedAt: "2026-11-16T10:00:00.000Z",
};

async function withRepository(callback) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "remotion-catalog-"));
  try {
    await callback(new FileAssetCatalogRepository(directory), directory);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
}

test("creates and retrieves validated catalog records", async () => {
  await withRepository(async (repository) => {
    const created = await repository.create(baseAsset);
    assert.deepEqual(created, baseAsset);
    assert.deepEqual(await repository.getById(baseAsset.id), baseAsset);
    await assert.rejects(() => repository.create(baseAsset), /already exists/);
  });
});

test("updates an existing record and rejects updates for unknown IDs", async () => {
  await withRepository(async (repository) => {
    await repository.create(baseAsset);
    const updated = { ...baseAsset, state: "archived", updatedAt: "2026-11-17T10:00:00.000Z" };
    assert.deepEqual(await repository.update(updated), updated);
    assert.deepEqual(await repository.getById(baseAsset.id), updated);
    await assert.rejects(
      () => repository.update({ ...updated, id: "b4aaf8e0-6f2d-4e54-8d5b-cd18cb0f46e1" }),
      /does not exist/,
    );
  });
});

test("searches by text, kind, state, category, license, and all requested tags", async () => {
  await withRepository(async (repository) => {
    await repository.create(baseAsset);
    await repository.create({
      ...baseAsset,
      id: "b4aaf8e0-6f2d-4e54-8d5b-cd18cb0f46e2",
      kind: "image",
      fileName: "city-cover.png",
      storagePath: "image/city-cover.png",
      mimeType: "image/png",
      category: "thumbnail",
      tags: ["city", "cover"],
      media: { width: 1280, height: 720 },
      license: { status: "verified", name: "Owned" },
      updatedAt: "2026-11-17T10:00:00.000Z",
    });

    const result = await repository.search({
      query: "CITY",
      kind: "image",
      state: "available",
      category: "thumbnail",
      licenseStatus: "verified",
      tags: ["city", "cover"],
    });
    assert.equal(result.total, 1);
    assert.equal(result.items[0].fileName, "city-cover.png");
  });
});

test("paginates results and validates pagination values", async () => {
  await withRepository(async (repository) => {
    await repository.create(baseAsset);
    await repository.create({
      ...baseAsset,
      id: "b4aaf8e0-6f2d-4e54-8d5b-cd18cb0f46e2",
      fileName: "second.mp4",
      storagePath: "video/second.mp4",
    });
    const firstPage = await repository.search({ limit: 1, offset: 0 });
    const secondPage = await repository.search({ limit: 1, offset: 1 });
    assert.equal(firstPage.total, 2);
    assert.equal(firstPage.items.length, 1);
    assert.equal(secondPage.items.length, 1);
    assert.notEqual(firstPage.items[0].id, secondPage.items[0].id);
    await assert.rejects(() => repository.search({ limit: 0 }), /limit/);
  });
});

test("returns null for missing IDs and rejects corrupt catalog records", async () => {
  await withRepository(async (repository, directory) => {
    assert.equal(await repository.getById("b4aaf8e0-6f2d-4e54-8d5b-cd18cb0f46e0"), null);
    await fs.writeFile(path.join(directory, "broken.json"), "{invalid");
    await assert.rejects(() => repository.search(), /Unable to read asset catalog record/);
  });
});
