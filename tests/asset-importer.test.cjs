const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { scanAssetDirectory } = require("../.test-build/features/assets/scanAssetDirectory.js");
const { importAssetFile } = require("../.test-build/features/assets/importAssetFile.js");

async function withTempDirectory(callback) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "remotion-assets-"));
  try {
    await callback(directory);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
}

test("scanner discovers supported media recursively and ignores unsupported/hidden files", async () => {
  await withTempDirectory(async (directory) => {
    await fs.mkdir(path.join(directory, "nested"));
    await fs.writeFile(path.join(directory, "nested", "clip.mp4"), Buffer.from("video"));
    await fs.writeFile(path.join(directory, "cover.PNG"), Buffer.from("image"));
    await fs.writeFile(path.join(directory, "notes.txt"), "ignore");
    await fs.mkdir(path.join(directory, ".private"));
    await fs.writeFile(path.join(directory, ".private", "secret.jpg"), Buffer.from("hidden"));

    const results = await scanAssetDirectory(directory);
    assert.deepEqual(results.map((item) => item.relativeSourcePath), ["cover.PNG", "nested/clip.mp4"]);
    assert.equal(results[0].kind, "image");
    assert.equal(results[1].mimeType, "video/mp4");
    assert.match(results[0].checksumSha256, /^[a-f0-9]{64}$/);
  });
});

test("scanner rejects invalid roots and enforces file size limits", async () => {
  await withTempDirectory(async (directory) => {
    const file = path.join(directory, "asset.png");
    await fs.writeFile(file, Buffer.from("12345"));
    await assert.rejects(() => scanAssetDirectory(file), /real directory/);
    await assert.deepEqual(await scanAssetDirectory(directory, { maxFileSizeBytes: 4 }), []);
  });
});

test("importer copies media into managed storage and returns a valid catalog record", async () => {
  await withTempDirectory(async (directory) => {
    const source = path.join(directory, "source");
    const assetRoot = path.join(directory, "managed");
    await fs.mkdir(source);
    await fs.writeFile(path.join(source, "aaa-first.png"), Buffer.from("first"));
    await fs.writeFile(path.join(source, "photo.jpg"), Buffer.from("jpeg-data"));

    const scannedFiles = await scanAssetDirectory(source);
    const scanned = scannedFiles.find((item) => item.fileName === "photo.jpg");
    const record = await importAssetFile(scanned, {
      assetRoot,
      category: "product-shot",
      tags: ["campaign"],
      now: new Date("2026-01-01T00:00:00.000Z"),
    });

    assert.equal(record.kind, "image");
    assert.equal(record.category, "product-shot");
    assert.equal(record.license.status, "unknown");
    assert.equal(await fs.readFile(path.join(assetRoot, record.storagePath), "utf8"), "jpeg-data");
  });
});

test("importer refuses a source that changed after scanning", async () => {
  await withTempDirectory(async (directory) => {
    const source = path.join(directory, "source");
    const assetRoot = path.join(directory, "managed");
    await fs.mkdir(source);
    const sourceFile = path.join(source, "sound.mp3");
    await fs.writeFile(sourceFile, Buffer.from("before"));
    const [scanned] = await scanAssetDirectory(source);
    await fs.writeFile(sourceFile, Buffer.from("after-change"));

    await assert.rejects(
      () => importAssetFile(scanned, { assetRoot }),
      /changed after scanning/,
    );
  });
});
