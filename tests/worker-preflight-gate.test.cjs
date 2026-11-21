const test = require("node:test");
const assert = require("node:assert/strict");
const { assertProductionPreflightReady } = require("../.test-build/features/batch/WorkerPreflightGate.js");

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

test("worker preflight allows a fully ready report", () => {
  assert.doesNotThrow(() => assertProductionPreflightReady(report([
    { id: "ollama", label: "Ollama", status: "ready", message: "Available." },
  ])));
});

test("worker preflight allows warnings and optional providers not configured", () => {
  assert.doesNotThrow(() => assertProductionPreflightReady(report([
    { id: "ollama", label: "Ollama", status: "ready", message: "Available." },
    { id: "edge-tts", label: "Edge TTS", status: "warning", message: "Online service not probed." },
    { id: "pocket-tts", label: "Pocket TTS", status: "not-configured", message: "Optional provider." },
  ])));
});

test("worker preflight blocks startup and reports every blocking dependency", () => {
  assert.throws(
    () => assertProductionPreflightReady(report([
      { id: "ollama", label: "Ollama", status: "blocked", message: "Model missing." },
      { id: "whisper", label: "Whisper", status: "blocked", message: "Package missing." },
    ])),
    (error) => {
      assert.match(error.message, /Ollama: Model missing\./);
      assert.match(error.message, /Whisper: Package missing\./);
      return true;
    },
  );
});
