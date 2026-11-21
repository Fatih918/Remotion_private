const test = require("node:test");
const assert = require("node:assert/strict");
const {
  assertProductionPreflightReady,
  assertTTSProviderReady,
} = require("../.test-build/features/batch/WorkerPreflightGate.js");

function report(checks) {
  return {
    checkedAt: "2026-11-21T00:00:00.000Z",
    status: checks.some((item) => item.status === "blocked")
      ? "blocked"
      : checks.some((item) => item.status === "warning" || item.status === "not-configured")
        ? "ready-with-warnings"
        : "ready",
    summary: {
      ready: checks.filter((item) => item.status === "ready").length,
      blocked: checks.filter((item) => item.status === "blocked").length,
      warning: checks.filter((item) => item.status === "warning").length,
      notConfigured: checks.filter((item) => item.status === "not-configured").length,
    },
    checks,
  };
}

function requiredChecks() {
  return [
    { id: "ffmpeg", label: "FFmpeg", status: "ready", message: "Available." },
    { id: "ffprobe", label: "FFprobe", status: "ready", message: "Available." },
    { id: "remotion", label: "Remotion runtime", status: "ready", message: "Available." },
    { id: "ollama", label: "Ollama", status: "ready", message: "Available." },
    { id: "whisper", label: "Whisper", status: "ready", message: "Available." },
  ];
}

test("worker preflight allows a fully ready report", () => {
  assert.doesNotThrow(() => assertProductionPreflightReady(report(requiredChecks())));
});

test("worker startup ignores optional Pocket TTS readiness", () => {
  assert.doesNotThrow(() => assertProductionPreflightReady(report([
    ...requiredChecks(),
    { id: "edge-tts", label: "Edge TTS", status: "warning", message: "Online service not probed." },
    { id: "pocket-tts", label: "Pocket TTS", status: "blocked", message: "Pocket package missing." },
  ])));
});

test("worker preflight blocks startup and reports every missing mandatory dependency", () => {
  assert.throws(
    () => assertProductionPreflightReady(report([
      { id: "ollama", label: "Ollama", status: "blocked", message: "Model missing." },
      { id: "whisper", label: "Whisper", status: "blocked", message: "Package missing." },
    ])),
    (error) => {
      assert.match(error.message, /FFmpeg: Required preflight check is missing\./);
      assert.match(error.message, /FFprobe: Required preflight check is missing\./);
      assert.match(error.message, /Ollama: Model missing\./);
      assert.match(error.message, /Whisper: Package missing\./);
      return true;
    },
  );
});

test("Edge TTS can run with an online-service warning", () => {
  assert.doesNotThrow(() => assertTTSProviderReady(report([
    { id: "edge-tts", label: "Edge TTS", status: "warning", message: "Online synthesis is not probed." },
  ]), "edge"));
});

test("Pocket TTS jobs require a ready Pocket preflight check", () => {
  assert.throws(
    () => assertTTSProviderReady(report([
      { id: "pocket-tts", label: "Pocket TTS", status: "not-configured", message: "Set config and reference audio." },
    ]), "pocket"),
    /Pocket TTS.*not ready: Set config and reference audio/,
  );
  assert.doesNotThrow(() => assertTTSProviderReady(report([
    { id: "pocket-tts", label: "Pocket TTS", status: "ready", message: "All dependencies available." },
  ]), "pocket"));
});

test("Coqui is rejected because it is not enabled for production jobs", () => {
  assert.throws(
    () => assertTTSProviderReady(report([]), "coqui"),
    /not enabled for production jobs/,
  );
});
