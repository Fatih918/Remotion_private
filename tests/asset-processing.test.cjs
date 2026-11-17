const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { processAssetRecord } = require("../.test-build/features/assets/processAssetRecord.js");

const baseRecord = (kind = "video") => ({
  id: "d9428888-122b-4eaa-8a4a-8e7a5c9d3c11",
  kind,
  fileName: kind === "audio" ? "voice.mp3" : "clip.mp4",
  storagePath: kind === "audio" ? "audio/voice.mp3" : "video/clip.mp4",
  mimeType: kind === "audio" ? "audio/mpeg" : "video/mp4",
  fileSizeBytes: 12,
  checksumSha256: "a".repeat(64),
  category: "test",
  tags: [],
  state: "available",
  source: { type: "uploaded" },
  license: { status: "unknown" },
  media: {},
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
});

async function withRoots(callback) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "asset-process-"));
  const assetRoot = path.join(root, "assets");
  const thumbnailRoot = path.join(root, "thumbnails");
  await fs.mkdir(path.join(assetRoot, "video"), { recursive: true });
  await fs.mkdir(path.join(assetRoot, "audio"), { recursive: true });
  await fs.writeFile(path.join(assetRoot, "video", "clip.mp4"), "video-data");
  await fs.writeFile(path.join(assetRoot, "audio", "voice.mp3"), "audio-data");
  try { await callback({ root, assetRoot, thumbnailRoot }); }
  finally { await fs.rm(root, { recursive: true, force: true }); }
}

test("extracts video metadata and creates a thumbnail", async () => {
  await withRoots(async ({ assetRoot, thumbnailRoot }) => {
    const record = baseRecord();
    const processed = await processAssetRecord(record, {
      assetRoot, thumbnailRoot,
      runCommand: async (command, args) => {
        if (command === "ffprobe") return JSON.stringify({
          streams: [{ codec_type: "video", width: 1920, height: 1080, duration: "12.5", avg_frame_rate: "30/1" }],
          format: { duration: "12.5" },
        });
        await fs.writeFile(args[args.length - 1], "thumbnail");
        return "";
      },
    });
    assert.deepEqual(processed.media, { width: 1920, height: 1080, durationSeconds: 12.5, frameRate: 30 });
    assert.equal(processed.thumbnailPath, `${record.id}.jpg`);
    assert.equal((await fs.stat(path.join(thumbnailRoot, processed.thumbnailPath))).size, 9);
  });
});

test("extracts audio duration without attempting to create a thumbnail", async () => {
  await withRoots(async ({ assetRoot, thumbnailRoot }) => {
    const processed = await processAssetRecord(baseRecord("audio"), {
      assetRoot, thumbnailRoot,
      runCommand: async () => JSON.stringify({
        streams: [{ codec_type: "audio", duration: "8.25" }],
        format: { duration: "8.25" },
      }),
    });
    assert.deepEqual(processed.media, { durationSeconds: 8.25 });
    assert.equal(processed.thumbnailPath, undefined);
  });
});

test("rejects paths that escape the asset root", async () => {
  await withRoots(async ({ assetRoot, thumbnailRoot }) => {
    const record = { ...baseRecord(), storagePath: "../outside.mp4" };
    await assert.rejects(
      processAssetRecord(record, { assetRoot, thumbnailRoot, runCommand: async () => "{}" }),
      /escaped its configured root/,
    );
  });
});

test("rejects invalid ffprobe output", async () => {
  await withRoots(async ({ assetRoot, thumbnailRoot }) => {
    await assert.rejects(
      processAssetRecord(baseRecord(), { assetRoot, thumbnailRoot, runCommand: async () => "not-json" }),
      /invalid JSON/,
    );
  });
});
