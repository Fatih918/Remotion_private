const assert = require("node:assert/strict");
const test = require("node:test");
const { mkdtemp, readFile, rm, writeFile } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join } = require("node:path");

const { EdgeTTSProvider } = require("../.test-build/features/voiceover/EdgeTTSProvider.js");
const { LocalPythonTTSProvider } = require("../.test-build/features/voiceover/LocalPythonTTSProvider.js");

test("uses the configured Indonesian Edge voice and writes an MP3", async () => {
  const directory = await mkdtemp(join(tmpdir(), "remotion-edge-tts-"));
  const outputPath = join(directory, "nested", "voiceover.mp3");
  let receivedConfiguration;
  let receivedText;
  let receivedPath;

  try {
    const provider = new EdgeTTSProvider({
      voice: "id-ID-GadisNeural",
      lang: "id-ID",
      ttsFactory: (configuration) => {
        receivedConfiguration = configuration;
        return {
          ttsPromise: async (text, path) => {
            receivedText = text;
            receivedPath = path;
            await writeFile(path, Buffer.from("fake-mp3"));
          },
        };
      },
    });

    await provider.synthesize({
      text: "  Halo, ini contoh narasi.  ",
      outputPath,
    });

    assert.deepEqual(receivedConfiguration, {
      voice: "id-ID-GadisNeural",
      lang: "id-ID",
      outputFormat: "audio-24khz-96kbitrate-mono-mp3",
      timeout: 60_000,
    });
    assert.equal(receivedText, "Halo, ini contoh narasi.");
    assert.equal(receivedPath, outputPath);
    assert.equal((await readFile(outputPath)).toString(), "fake-mp3");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("uses Indonesian defaults when no voice options are provided", () => {
  let receivedConfiguration;
  new EdgeTTSProvider({
    ttsFactory: (configuration) => {
      receivedConfiguration = configuration;
      return { ttsPromise: async () => undefined };
    },
  });

  assert.equal(receivedConfiguration.voice, "id-ID-ArdiNeural");
  assert.equal(receivedConfiguration.lang, "id-ID");
});

test("rejects empty narration before invoking Edge TTS", async () => {
  let synthesisCalled = false;
  const provider = new EdgeTTSProvider({
    ttsFactory: () => ({
      ttsPromise: async () => {
        synthesisCalled = true;
      },
    }),
  });

  await assert.rejects(
    provider.synthesize({ text: "  ", outputPath: "out/audio.mp3" }),
    /must not be empty/i,
  );
  assert.equal(synthesisCalled, false);
});

test("rejects empty output paths before invoking Edge TTS", async () => {
  let synthesisCalled = false;
  const provider = new EdgeTTSProvider({
    ttsFactory: () => ({
      ttsPromise: async () => {
        synthesisCalled = true;
      },
    }),
  });

  await assert.rejects(
    provider.synthesize({ text: "Narasi valid.", outputPath: " " }),
    /output path must not be empty/i,
  );
  assert.equal(synthesisCalled, false);
});

test("surfaces Edge TTS failures", async () => {
  const provider = new EdgeTTSProvider({
    ttsFactory: () => ({
      ttsPromise: async () => {
        throw new Error("Edge TTS connection failed");
      },
    }),
  });

  await assert.rejects(
    provider.synthesize({
      text: "Narasi valid.",
      outputPath: "out/should-not-exist.mp3",
    }),
    /Edge TTS connection failed/i,
  );
});


test("rejects an already-aborted Edge TTS request before starting synthesis", async () => {
  let synthesisCalled = false;
  const controller = new AbortController();
  controller.abort();
  const provider = new EdgeTTSProvider({
    ttsFactory: () => ({
      ttsPromise: async () => { synthesisCalled = true; },
    }),
  });

  await assert.rejects(
    provider.synthesize({
      text: "Narasi valid.",
      outputPath: "out/cancelled.mp3",
      signal: controller.signal,
    }),
    /abort/i,
  );
  assert.equal(synthesisCalled, false);
});

test("terminates a running local Python TTS process when its signal is aborted", async () => {
  const directory = await mkdtemp(join(tmpdir(), "remotion-local-tts-cancel-"));
  const scriptPath = join(directory, "slow-child.js");
  const controller = new AbortController();

  try {
    await writeFile(scriptPath, "setTimeout(() => {}, 30000);\\n", "utf8");
    const provider = new LocalPythonTTSProvider({
      backend: "pocket",
      pythonExecutable: process.execPath,
      scriptPath,
      referenceAudio: join(directory, "reference.wav"),
      timeoutMs: 30_000,
    });
    const synthesis = provider.synthesize({
      text: "Narasi yang akan dibatalkan.",
      outputPath: join(directory, "cancelled.wav"),
      signal: controller.signal,
    });

    await new Promise((resolve) => setTimeout(resolve, 100));
    controller.abort();
    await assert.rejects(synthesis, /cancelled/i);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
