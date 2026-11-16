const assert = require("node:assert/strict");
const test = require("node:test");
const { mkdtemp, readFile, rm, writeFile } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join } = require("node:path");

const { EdgeTTSProvider } = require("../.test-build/features/voiceover/EdgeTTSProvider.js");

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
