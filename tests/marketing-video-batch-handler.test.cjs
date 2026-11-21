const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { randomUUID, createHash } = require("node:crypto");
const { createMarketingVideoBatchHandler } = require("../.test-build/features/batch/MarketingVideoBatchHandler.js");

function createPreset(overrides = {}) {
  const now = new Date().toISOString();
  return {
    id: "vertical-marketing",
    name: "Vertical Marketing",
    compositionId: "MarketingVideo",
    format: { width: 720, height: 1280, fps: 30 },
    render: { codec: "h264", concurrency: 1 },
    style: { accentColor: "#F97316", backgroundColor: "#111827", textColor: "#FFFFFF" },
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function createContext(payload) {
  const calls = [];
  return {
    job: { id: randomUUID(), payload },
    signal: new AbortController().signal,
    reportProgress: (...args) => calls.push(["progress", ...args]),
    log: (...args) => calls.push(["log", ...args]),
    throwIfCancelled: () => undefined,
    calls,
  };
}

const brief = {
  brandName: "Credo",
  productName: "Starter Pack",
  productDescription: "A practical digital product for new users.",
  targetAudience: "Beginner creators",
  keyFeatures: ["Simple", "Practical"],
  tone: "educational",
  objective: "awareness",
};

test("marketing batch handler runs script, voice-over, subtitles, render, QC and output registration", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "marketing-batch-"));
  const publicDirectory = path.join(root, "public");
  const workspaceDirectory = path.join(root, "jobs");
  const context = createContext({ brief, presetId: "vertical-marketing" });
  const calls = [];
  const receivedTtsSignals = [];
  let receivedSubtitleSignal;
  const handler = createMarketingVideoBatchHandler({
    publicDirectory,
    workspaceDirectory,
    textProvider: {
      generateText: async () => JSON.stringify({
        hook: "A better way to work.",
        problem: "Manual work takes too much time.",
        solution: "Use a simpler workflow.",
        benefits: ["Save time", "Stay organized"],
        callToAction: "Start today.",
      }),
    },
    voiceoverProvider: {
      synthesize: async ({ outputPath, signal }) => {
        receivedTtsSignals.push(signal);
        await fs.mkdir(path.dirname(outputPath), { recursive: true });
        await fs.writeFile(outputPath, Buffer.from("mock-audio"));
        calls.push(["voice", outputPath]);
      },
    },
    subtitleProvider: {
      transcribeMany: async (audioPaths, signal) => {
        receivedSubtitleSignal = signal;
        calls.push(["transcribe", audioPaths.length]);
        return audioPaths.map(() => []);
      },
    },
    presets: { getById: async () => createPreset() },
    renderVideo: async (request) => {
      calls.push(["render", request.compositionId, request.preset.render.codec]);
      await fs.mkdir(path.dirname(request.outputPath), { recursive: true });
      await fs.writeFile(request.outputPath, Buffer.from([0, 0, 0, 8, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]));
    },
    qualityCheck: async () => ({
      status: "passed",
      filePath: "mock.mp4",
      fileSizeBytes: 12,
      checkedAt: new Date().toISOString(),
      checks: [],
    }),
    outputManager: {
      register: async (input) => {
        calls.push(["register", input.qcStatus]);
        return { id: "output-1", ...input };
      },
    },
  });

  try {
    const result = await handler(context);
    assert.equal(result.id, "output-1");
    assert.equal(receivedTtsSignals.length, 5);
    assert.ok(receivedTtsSignals.every((signal) => signal === context.signal));
    assert.equal(receivedSubtitleSignal, context.signal);
    assert.equal(calls.filter(([name]) => name === "voice").length, 5);
    assert.deepEqual(calls.find(([name]) => name === "transcribe"), ["transcribe", 5]);
    assert.ok(calls.some(([name]) => name === "render"));
    assert.ok(calls.some(([name]) => name === "register"));
    const propsPath = path.join(workspaceDirectory, context.job.id, "composition-props.json");
    const props = JSON.parse(await fs.readFile(propsPath, "utf8"));
    assert.equal(props.voiceover.hook, `voiceover/batch/${context.job.id}/hook.mp3`);
    assert.equal(props.subtitles.callToAction.length, 0);
    assert.ok(context.calls.some(([name, progress]) => name === "progress" && progress === 100));
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("marketing batch handler rejects unsupported preset formats before generating media", async () => {
  let generationCalled = false;
  const handler = createMarketingVideoBatchHandler({
    textProvider: {
      generateText: async () => { generationCalled = true; return "{}"; },
    },
    voiceoverProvider: { synthesize: async () => undefined },
    subtitleProvider: { transcribeMany: async () => [] },
    presets: { getById: async () => createPreset({ format: { width: 1080, height: 1920, fps: 30 } }) },
    renderVideo: async () => undefined,
    outputManager: { register: async () => ({}) },
    qualityCheck: async () => ({ status: "passed", filePath: "", fileSizeBytes: 1, checkedAt: "", checks: [] }),
  });
  const context = createContext({ brief, presetId: "vertical-marketing" });
  await assert.rejects(handler(context), /720x1280, 30 FPS/);
  assert.equal(generationCalled, false);
});


test("marketing batch handler recovers a verified output without regenerating media", async () => {
  const jobId = randomUUID();
  let generationCalled = false;
  const committed = {
    id: jobId,
    jobId,
    presetId: "vertical-marketing",
    compositionId: "MarketingVideo",
    fileName: jobId + ".mp4",
    relativePath: "files/jobs/" + jobId + ".mp4",
    mimeType: "video/mp4",
    fileSizeBytes: 10,
    checksumSha256: "a".repeat(64),
    qcStatus: "passed",
    createdAt: new Date().toISOString(),
  };
  const handler = createMarketingVideoBatchHandler({
    textProvider: { generateText: async () => { generationCalled = true; return "{}"; } },
    voiceoverProvider: { synthesize: async () => { generationCalled = true; } },
    subtitleProvider: { transcribeMany: async () => { generationCalled = true; return []; } },
    presets: { getById: async () => createPreset() },
    outputManager: {
      register: async () => committed,
      getByJobId: async () => committed,
      verify: async () => ({ valid: true }),
    },
    renderVideo: async () => { generationCalled = true; },
  });
  const context = createContext({ brief, presetId: "vertical-marketing" });
  context.job.id = jobId;
  const result = await handler(context);
  assert.equal(result.id, jobId);
  assert.equal(generationCalled, false);
  assert.ok(context.calls.some(([name, progress]) => name === "progress" && progress === 100));
});


test("marketing batch handler selects verified catalog assets and stages scene visuals", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "marketing-assets-"));
  const assetRoot = path.join(root, "asset-library");
  const publicDirectory = path.join(root, "public");
  const workspaceDirectory = path.join(root, "jobs");
  const assetIds = [randomUUID(), randomUUID(), randomUUID()];
  const tags = ["hero", "pain", "demo"];
  const records = [];
  await fs.mkdir(path.join(assetRoot, "image"), { recursive: true });
  for (let index = 0; index < assetIds.length; index += 1) {
    const content = Buffer.from("mock-image-" + index);
    const storagePath = "image/" + assetIds[index] + ".png";
    await fs.writeFile(path.join(assetRoot, storagePath), content);
    records.push({
      id: assetIds[index],
      kind: "image",
      fileName: assetIds[index] + ".png",
      storagePath,
      mimeType: "image/png",
      fileSizeBytes: content.length,
      checksumSha256: createHash("sha256").update(content).digest("hex"),
      category: "marketing",
      tags: [tags[index]],
      state: "available",
      source: { type: "uploaded" },
      license: { status: "verified", name: "Owned media" },
      media: { width: 1080, height: 1920 },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }
  const context = createContext({
    brief,
    presetId: "vertical-marketing",
    assetRequirements: {
      hook: { kind: "image", category: "marketing", requiredTags: ["hero"] },
      problem: { kind: "image", category: "marketing", requiredTags: ["pain"] },
      solution: { kind: "image", category: "marketing", requiredTags: ["demo"] },
    },
  });
  const handler = createMarketingVideoBatchHandler({
    publicDirectory,
    workspaceDirectory,
    assetRoot,
    assetCatalog: {
      search: async (filters) => {
        const items = records.filter((asset) =>
          (!filters.kind || asset.kind === filters.kind) &&
          (!filters.category || asset.category === filters.category) &&
          (!filters.licenseStatus || asset.license.status === filters.licenseStatus),
        );
        return { items, total: items.length, limit: 500, offset: 0 };
      },
      getById: async (id) => records.find((asset) => asset.id === id) ?? null,
    },
    textProvider: {
      generateText: async () => JSON.stringify({
        hook: "A better way to work.",
        problem: "Manual work takes too much time.",
        solution: "Use a simpler workflow.",
        benefits: ["Save time"],
        callToAction: "Start today.",
      }),
    },
    voiceoverProvider: {
      synthesize: async ({ outputPath }) => {
        await fs.mkdir(path.dirname(outputPath), { recursive: true });
        await fs.writeFile(outputPath, Buffer.from("mock-audio"));
      },
    },
    subtitleProvider: { transcribeMany: async (paths) => paths.map(() => []) },
    presets: { getById: async () => createPreset() },
    renderVideo: async (request) => {
      await fs.mkdir(path.dirname(request.outputPath), { recursive: true });
      await fs.writeFile(request.outputPath, Buffer.from([0, 0, 0, 8, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]));
    },
    qualityCheck: async () => ({
      status: "passed",
      filePath: "mock.mp4",
      fileSizeBytes: 12,
      checkedAt: new Date().toISOString(),
      checks: [],
    }),
    outputManager: { register: async (input) => ({ id: "asset-output", ...input }) },
  });

  try {
    await handler(context);
    const propsPath = path.join(workspaceDirectory, context.job.id, "composition-props.json");
    const props = JSON.parse(await fs.readFile(propsPath, "utf8"));
    assert.equal(props.visuals.hook.assetId, assetIds[0]);
    assert.equal(props.visuals.problem.assetId, assetIds[1]);
    assert.equal(props.visuals.solution.assetId, assetIds[2]);
    for (const visual of Object.values(props.visuals)) {
      const stagedPath = path.join(publicDirectory, ...visual.src.split("/"));
      assert.equal((await fs.stat(stagedPath)).isFile(), true);
    }
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("marketing batch handler rejects missing or unverified scene assets before script generation", async () => {
  let generationCalled = false;
  const handler = createMarketingVideoBatchHandler({
    assetRoot: process.cwd(),
    assetCatalog: { search: async () => ({ items: [], total: 0, limit: 500, offset: 0 }), getById: async () => null },
    textProvider: { generateText: async () => { generationCalled = true; return "{}"; } },
    voiceoverProvider: { synthesize: async () => undefined },
    subtitleProvider: { transcribeMany: async () => [] },
    presets: { getById: async () => createPreset() },
    renderVideo: async () => undefined,
    outputManager: { register: async () => ({}) },
  });
  const context = createContext({
    brief,
    presetId: "vertical-marketing",
    assetRequirements: { hook: { kind: "image", category: "missing" } },
  });
  await assert.rejects(handler(context), /No eligible image asset matched scene "hook"/);
  assert.equal(generationCalled, false);
});

test("marketing batch handler dispatches the requested local TTS provider and uses WAV paths", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "marketing-batch-tts-"));
  const publicDirectory = path.join(root, "public");
  const workspaceDirectory = path.join(root, "jobs");
  const context = createContext({ brief, presetId: "vertical-marketing", ttsProvider: "pocket" });
  let pocketCalls = 0;
  let edgeCalls = 0;
  const handler = createMarketingVideoBatchHandler({
    publicDirectory,
    workspaceDirectory,
    textProvider: {
      generateText: async () => JSON.stringify({
        hook: "Hook.", problem: "Problem.", solution: "Solution.",
        benefits: ["Benefit."], callToAction: "CTA.",
      }),
    },
    voiceoverProvider: {
      synthesize: async () => { edgeCalls += 1; },
    },
    voiceoverProviders: {
      pocket: {
        fileExtension: ".wav",
        synthesize: async ({ outputPath }) => {
          pocketCalls += 1;
          await fs.mkdir(path.dirname(outputPath), { recursive: true });
          await fs.writeFile(outputPath, Buffer.from("mock-wav"));
        },
      },
    },
    subtitleProvider: { transcribeMany: async (paths) => paths.map(() => []) },
    presets: { getById: async () => createPreset() },
    renderVideo: async (request) => {
      await fs.mkdir(path.dirname(request.outputPath), { recursive: true });
      await fs.writeFile(request.outputPath, Buffer.from([0, 0, 0, 8, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]));
    },
    qualityCheck: async () => ({
      status: "passed", filePath: "mock.mp4", fileSizeBytes: 12,
      checkedAt: new Date().toISOString(), checks: [],
    }),
    outputManager: { register: async (input) => ({ id: "tts-output", ...input }) },
  });

  try {
    await handler(context);
    assert.equal(pocketCalls, 5);
    assert.equal(edgeCalls, 0);
    const propsPath = path.join(workspaceDirectory, context.job.id, "composition-props.json");
    const props = JSON.parse(await fs.readFile(propsPath, "utf8"));
    assert.match(props.voiceover.hook, /hook\.wav$/);
    assert.equal((await fs.stat(path.join(publicDirectory, props.voiceover.hook))).isFile(), true);
    assert.ok(context.calls.some(([kind, level, message]) =>
      kind === "log" && level === "info" && message.includes("pocket TTS")));
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("marketing batch handler checks selected TTS readiness before script generation", async () => {
  let generationCalled = false;
  let ttsCalled = false;
  const context = createContext({ brief, presetId: "vertical-marketing", ttsProvider: "pocket" });
  const handler = createMarketingVideoBatchHandler({
    textProvider: {
      generateText: async () => { generationCalled = true; return "{}"; },
    },
    voiceoverProvider: {
      synthesize: async () => { ttsCalled = true; },
    },
    voiceoverProviders: {
      pocket: { fileExtension: ".wav", synthesize: async () => { ttsCalled = true; } },
    },
    assertTTSProviderReady: (providerId) => {
      assert.equal(providerId, "pocket");
      throw new Error('TTS provider "pocket" is not ready: Set POCKET_TTS_CONFIG and POCKET_TTS_REFERENCE_AUDIO.');
    },
    subtitleProvider: { transcribeMany: async () => [] },
    presets: { getById: async () => createPreset() },
    renderVideo: async () => undefined,
    outputManager: { register: async () => ({}) },
  });

  await assert.rejects(handler(context), /TTS provider "pocket" is not ready/);
  assert.equal(generationCalled, false);
  assert.equal(ttsCalled, false);
});

test("marketing batch handler continues when Edge TTS preflight reports an online warning", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "marketing-edge-preflight-"));
  let edgeCalls = 0;
  const context = createContext({ brief, presetId: "vertical-marketing", ttsProvider: "edge" });
  const handler = createMarketingVideoBatchHandler({
    publicDirectory: path.join(root, "public"),
    workspaceDirectory: path.join(root, "jobs"),
    textProvider: {
      generateText: async () => JSON.stringify({
        hook: "Hook.", problem: "Problem.", solution: "Solution.",
        benefits: ["Benefit."], callToAction: "CTA.",
      }),
    },
    voiceoverProvider: {
      synthesize: async ({ outputPath }) => {
        edgeCalls += 1;
        await fs.mkdir(path.dirname(outputPath), { recursive: true });
        await fs.writeFile(outputPath, Buffer.from("mock-audio"));
      },
    },
    assertTTSProviderReady: (providerId) => {
      assert.equal(providerId, "edge");
      // The Edge preflight warning means online reachability was not probed; it is not a blocker.
    },
    subtitleProvider: { transcribeMany: async (paths) => paths.map(() => []) },
    presets: { getById: async () => createPreset() },
    renderVideo: async (request) => {
      await fs.mkdir(path.dirname(request.outputPath), { recursive: true });
      await fs.writeFile(request.outputPath, Buffer.from([0, 0, 0, 8, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]));
    },
    qualityCheck: async () => ({
      status: "passed", filePath: "mock.mp4", fileSizeBytes: 12,
      checkedAt: new Date().toISOString(), checks: [],
    }),
    outputManager: { register: async (input) => ({ id: "edge-output", ...input }) },
  });

  try {
    await handler(context);
    assert.equal(edgeCalls, 5);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
