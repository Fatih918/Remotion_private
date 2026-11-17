const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { FileAssetCatalogRepository } = require("../.test-build/features/assets/FileAssetCatalogRepository.js");
const { selectAssets } = require("../.test-build/features/assets/selectAssets.js");

const baseAsset = {
  id: "c4aaf8e0-6f2d-4e54-8d5b-cd18cb0f46e0",
  kind: "video",
  fileName: "city-b-roll.mp4",
  storagePath: "video/city-b-roll.mp4",
  mimeType: "video/mp4",
  fileSizeBytes: 1024,
  checksumSha256: "b".repeat(64),
  category: "lifestyle",
  tags: ["city", "b-roll"],
  state: "available",
  source: { type: "uploaded" },
  license: { status: "verified", name: "Owned" },
  media: { width: 1920, height: 1080, durationSeconds: 12.5 },
  createdAt: "2026-11-16T10:00:00.000Z",
  updatedAt: "2026-11-16T10:00:00.000Z",
};

async function withRepository(callback) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "remotion-selector-"));
  try {
    await callback(new FileAssetCatalogRepository(directory));
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
}

test("selects the highest-ranked eligible asset deterministically", async () => {
  await withRepository(async (repository) => {
    await repository.create(baseAsset);
    await repository.create({
      ...baseAsset,
      id: "c4aaf8e0-6f2d-4e54-8d5b-cd18cb0f46e1",
      fileName: "portrait-city.mp4",
      storagePath: "video/portrait-city.mp4",
      tags: ["city", "portrait"],
      media: { width: 1080, height: 1920, durationSeconds: 12 },
      updatedAt: "2026-11-17T10:00:00.000Z",
    });

    const result = await selectAssets(repository, {
      kind: "video",
      requiredTags: ["city", "portrait"],
      orientation: "portrait",
      targetDurationSeconds: 12,
    });
    assert.equal(result.scannedCount, 2);
    assert.equal(result.eligibleCount, 1);
    assert.equal(result.selected.asset.fileName, "portrait-city.mp4");
    assert.deepEqual(result.selected.matchedTags, ["city", "portrait"]);
  });
});

test("excludes unknown and restricted licenses by default", async () => {
  await withRepository(async (repository) => {
    await repository.create(baseAsset);
    await repository.create({
      ...baseAsset,
      id: "c4aaf8e0-6f2d-4e54-8d5b-cd18cb0f46e1",
      license: { status: "unknown" },
    });
    await repository.create({
      ...baseAsset,
      id: "c4aaf8e0-6f2d-4e54-8d5b-cd18cb0f46e2",
      license: { status: "restricted" },
    });
    const strict = await selectAssets(repository, { kind: "video" });
    assert.equal(strict.eligibleCount, 1);
    const permissive = await selectAssets(repository, { kind: "video", licensePolicy: "allow-unknown" });
    assert.equal(permissive.eligibleCount, 2);
  });
});

test("filters by minimum dimensions and duration and returns an explicit empty selection", async () => {
  await withRepository(async (repository) => {
    await repository.create(baseAsset);
    const result = await selectAssets(repository, {
      kind: "video",
      minWidth: 3840,
      minDurationSeconds: 20,
    });
    assert.equal(result.selected, null);
    assert.equal(result.eligibleCount, 0);
  });
});

test("paginates through catalogs larger than one repository page", async () => {
  let calls = 0;
  const catalog = {
    async search(filters) {
      calls += 1;
      return {
        items: calls === 1 ? [baseAsset] : [],
        total: 1,
        limit: filters.limit,
        offset: filters.offset,
      };
    },
  };
  const result = await selectAssets(catalog, { kind: "video" });
  assert.equal(result.scannedCount, 1);
  assert.equal(calls, 1);
});

test("validates selection constraints", async () => {
  await withRepository(async (repository) => {
    await assert.rejects(
      () => selectAssets(repository, { kind: "video", minDurationSeconds: 20, maxDurationSeconds: 10 }),
      /minimum duration/,
    );
    await assert.rejects(
      () => selectAssets(repository, { kind: "video", minWidth: 0 }),
      /positive finite number/,
    );
  });
});
