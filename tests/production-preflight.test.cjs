const test = require("node:test");
const assert = require("node:assert/strict");
const { runProductionPreflight } = require("../.test-build/features/dashboard/ProductionPreflight.js");

function readyOptions(overrides = {}) {
  return {
    projectRoot: process.cwd(),
    ollamaModel: "qwen3:1.7b",
    whisperPython: "python-whisper",
    pocketPython: "python-pocket",
    pocketConfig: "models/pocket/config.json",
    pocketReferenceAudio: "voices/reference.wav",
    runCommand: async (command) => {
      if (command === "ffmpeg" || command === "ffprobe") return "version";
      if (command === "python-whisper") return JSON.stringify({ faster_whisper: true, whisper: false });
      if (command === "python-pocket") return JSON.stringify({ pocket_tts: true, scipy: true, numpy: true });
      throw new Error("unexpected command");
    },
    fetch: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ models: [{ name: "qwen3:1.7b" }] }),
    }),
    fileExists: async () => true,
    ...overrides,
  };
}

test("reports ready local dependencies without running inference", async () => {
  const report = await runProductionPreflight(readyOptions());
  assert.equal(report.status, "ready-with-warnings");
  assert.equal(report.summary.blocked, 0);
  assert.equal(report.checks.find((item) => item.id === "ffmpeg").status, "ready");
  assert.equal(report.checks.find((item) => item.id === "ffprobe").status, "ready");
  assert.equal(report.checks.find((item) => item.id === "ollama").status, "ready");
  assert.equal(report.checks.find((item) => item.id === "whisper").status, "ready");
  assert.equal(report.checks.find((item) => item.id === "pocket-tts").status, "ready");
  assert.equal(report.checks.find((item) => item.id === "edge-tts").status, "warning");
});

test("blocks missing required tools and Ollama model while keeping optional Pocket TTS unconfigured", async () => {
  const report = await runProductionPreflight(readyOptions({
    runCommand: async (command) => {
      if (command === "ffmpeg") throw new Error("not found");
      if (command === "ffprobe") return "version";
      if (command === "python-whisper") return JSON.stringify({ faster_whisper: false, whisper: false });
      throw new Error("unexpected command");
    },
    fetch: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ models: [{ name: "other-model" }] }),
    }),
    pocketConfig: undefined,
    pocketReferenceAudio: undefined,
  }));
  assert.equal(report.status, "blocked");
  assert.equal(report.checks.find((item) => item.id === "ffmpeg").status, "blocked");
  assert.equal(report.checks.find((item) => item.id === "ollama").status, "blocked");
  assert.equal(report.checks.find((item) => item.id === "whisper").status, "blocked");
  assert.equal(report.checks.find((item) => item.id === "pocket-tts").status, "not-configured");
});

test("reports Ollama connection failures without throwing the diagnostics request", async () => {
  const report = await runProductionPreflight(readyOptions({
    fetch: async () => { throw new Error("connection refused"); },
  }));
  assert.equal(report.checks.find((item) => item.id === "ollama").status, "blocked");
  assert.match(report.checks.find((item) => item.id === "ollama").message, /Cannot reach/);
});
