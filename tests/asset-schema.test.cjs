const assert = require("node:assert/strict");
const test = require("node:test");

const { assetRecordSchema } = require("../.test-build/schemas/asset.js");

const validAsset = {
  id: "b4aaf8e0-6f2d-4e54-8d5b-cd18cb0f46e0",
  kind: "video",
  fileName: "city-b-roll.mp4",
  storagePath: "video/city/city-b-roll.mp4",
  mimeType: "video/mp4",
  fileSizeBytes: 1024,
  checksumSha256: "a".repeat(64),
  category: "lifestyle",
  tags: ["city", "b-roll"],
  state: "available",
  source: { type: "stock", name: "City B-roll", url: "https://example.com/source" },
  license: { status: "verified", name: "Example License", url: "https://example.com/license" },
  media: { width: 1920, height: 1080, durationSeconds: 12.5, frameRate: 30 },
  createdAt: "2026-11-16T10:00:00.000Z",
  updatedAt: "2026-11-16T10:00:00.000Z",
};

test("accepts a valid asset record", () => {
  assert.deepEqual(assetRecordSchema.parse(validAsset), validAsset);
});

test("rejects absolute and traversal storage paths", () => {
  for (const storagePath of [
    "/private/video.mp4",
    "../video.mp4",
    "video/../../private.mp4",
    "C:/media/video.mp4",
    "video\\clip.mp4",
  ]) {
    assert.equal(
      assetRecordSchema.safeParse({ ...validAsset, storagePath }).success,
      false,
      storagePath,
    );
  }
});

test("rejects duplicate tags and invalid checksums", () => {
  assert.equal(
    assetRecordSchema.safeParse({ ...validAsset, tags: ["city", "city"] }).success,
    false,
  );
  assert.equal(
    assetRecordSchema.safeParse({ ...validAsset, checksumSha256: "not-a-checksum" }).success,
    false,
  );
});

test("requires width and height to be provided together", () => {
  assert.equal(
    assetRecordSchema.safeParse({
      ...validAsset,
      media: { width: 1920, durationSeconds: 12.5 },
    }).success,
    false,
  );
});

test("rejects image records with a duration", () => {
  assert.equal(
    assetRecordSchema.safeParse({
      ...validAsset,
      kind: "image",
      media: { width: 1920, height: 1080, durationSeconds: 4 },
    }).success,
    false,
  );
});

test("rejects MIME types that do not match the asset kind", () => {
  assert.equal(
    assetRecordSchema.safeParse({ ...validAsset, mimeType: "image/png" }).success,
    false,
  );
});

test("requires source URLs for stock assets and labels for verified licenses", () => {
  assert.equal(
    assetRecordSchema.safeParse({
      ...validAsset,
      source: { type: "stock", name: "Stock footage" },
    }).success,
    false,
  );
  assert.equal(
    assetRecordSchema.safeParse({
      ...validAsset,
      license: { status: "verified" },
    }).success,
    false,
  );
});

test("accepts audio records without video dimensions", () => {
  const audioAsset = {
    ...validAsset,
    kind: "audio",
    fileName: "ambient.mp3",
    storagePath: "audio/ambient.mp3",
    mimeType: "audio/mpeg",
    media: { durationSeconds: 30 },
  };
  assert.equal(assetRecordSchema.safeParse(audioAsset).success, true);
});

test("rejects an update timestamp earlier than creation", () => {
  assert.equal(
    assetRecordSchema.safeParse({
      ...validAsset,
      updatedAt: "2026-11-15T10:00:00.000Z",
    }).success,
    false,
  );
});

test("rejects unknown fields to keep the catalog contract explicit", () => {
  assert.equal(
    assetRecordSchema.safeParse({ ...validAsset, untrackedField: true }).success,
    false,
  );
});
