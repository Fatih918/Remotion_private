const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { FileTemplatePresetRepository } = require("../.test-build/features/templates/FileTemplatePresetRepository.js");

const preset = (overrides = {}) => ({
  id: "vertical-social",
  name: "Vertical Social",
  compositionId: "MarketingVideo",
  format: { width: 720, height: 1280, fps: 30 },
  render: { codec: "h264", concurrency: 1 },
  style: { accentColor: "#F97316", backgroundColor: "#111827", textColor: "#FFFFFF" },
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
});

async function withRepository(callback) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "template-presets-"));
  try { await callback(new FileTemplatePresetRepository(root)); }
  finally { await fs.rm(root, { recursive: true, force: true }); }
}

test("creates, retrieves, and lists presets deterministically", async () => {
  await withRepository(async (repository) => {
    await repository.create(preset());
    await repository.create(preset({ id: "landscape-promo", name: "Landscape Promo", compositionId: "Promo", format: { width: 1920, height: 1080, fps: 30 } }));
    assert.equal((await repository.getById("vertical-social")).name, "Vertical Social");
    assert.deepEqual((await repository.list()).map((item) => item.id), ["landscape-promo", "vertical-social"]);
  });
});

test("rejects duplicate creation and updates existing presets", async () => {
  await withRepository(async (repository) => {
    await repository.create(preset());
    await assert.rejects(repository.create(preset()), /already exists/);
    const updated = preset({ name: "Updated Vertical", updatedAt: "2026-01-02T00:00:00.000Z" });
    await repository.update(updated);
    assert.equal((await repository.getById(updated.id)).name, "Updated Vertical");
    await assert.rejects(repository.update(preset({ id: "missing-preset" })), /does not exist/);
  });
});

test("rejects invalid dimensions, colors, codecs, and unknown fields", async () => {
  await withRepository(async (repository) => {
    await assert.rejects(repository.create(preset({ format: { width: 0, height: 1280, fps: 30 } })));
    await assert.rejects(repository.create(preset({ style: { accentColor: "orange", backgroundColor: "#111827", textColor: "#FFFFFF" } })));
    await assert.rejects(repository.create(preset({ render: { codec: "avi", concurrency: 1 } })));
    await assert.rejects(repository.create({ ...preset(), unexpected: true }));
  });
});

test("returns null for missing presets and rejects traversal IDs", async () => {
  await withRepository(async (repository) => {
    assert.equal(await repository.getById("missing"), null);
    await assert.rejects(repository.getById("../escape"));
  });
});
