const assert = require("node:assert/strict");
const test = require("node:test");
const { mkdtemp, readFile, rm } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join } = require("node:path");

const { ElevenLabsProvider } = require("../.test-build/features/voiceover/ElevenLabsProvider.js");

test("sends narration to ElevenLabs and writes the returned MP3", async () => {
  const directory = await mkdtemp(join(tmpdir(), "remotion-voiceover-"));
  const outputPath = join(directory, "nested", "voiceover.mp3");
  let requestedUrl = "";
  let requestedInit;

  try {
    const provider = new ElevenLabsProvider({
      apiKey: "test-api-key",
      voiceId: "voice-123",
      fetchImplementation: async (url, init) => {
        requestedUrl = url;
        requestedInit = init;
        return new Response(Buffer.from("fake-mp3"), {
          status: 200,
          headers: { "Content-Type": "audio/mpeg" },
        });
      },
    });

    await provider.synthesize({
      text: "  Halo, ini contoh narasi.  ",
      outputPath,
    });

    assert.equal(
      requestedUrl,
      "https://api.elevenlabs.io/v1/text-to-speech/voice-123",
    );
    assert.equal(requestedInit.method, "POST");
    assert.equal(requestedInit.headers["xi-api-key"], "test-api-key");
    assert.equal(requestedInit.headers.Accept, "audio/mpeg");
    assert.deepEqual(JSON.parse(requestedInit.body), {
      text: "Halo, ini contoh narasi.",
      model_id: "eleven_multilingual_v2",
      voice_settings: {
        stability: 0.5,
        similarity_boost: 0.75,
        style: 0.3,
      },
    });
    assert.equal((await readFile(outputPath)).toString(), "fake-mp3");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("requires an API key and voice ID", () => {
  assert.throws(
    () => new ElevenLabsProvider({ apiKey: "", voiceId: "voice-123" }),
    /ELEVENLABS_API_KEY is required/i,
  );
  assert.throws(
    () => new ElevenLabsProvider({ apiKey: "test-key", voiceId: " " }),
    /voice ID is required/i,
  );
});

test("rejects empty narration before making an API request", async () => {
  let requestCalled = false;
  const provider = new ElevenLabsProvider({
    apiKey: "test-key",
    voiceId: "voice-123",
    fetchImplementation: async () => {
      requestCalled = true;
      return new Response(Buffer.from("audio"));
    },
  });

  await assert.rejects(
    provider.synthesize({ text: "  ", outputPath: "out/audio.mp3" }),
    /must not be empty/i,
  );
  assert.equal(requestCalled, false);
});

test("surfaces provider errors without writing an audio file", async () => {
  const provider = new ElevenLabsProvider({
    apiKey: "test-key",
    voiceId: "voice-123",
    fetchImplementation: async () =>
      new Response("Invalid API key", { status: 401 }),
  });

  await assert.rejects(
    provider.synthesize({
      text: "Narasi valid.",
      outputPath: "out/should-not-exist.mp3",
    }),
    /ElevenLabs request failed \(401\)/i,
  );
});

test("rejects an empty audio response", async () => {
  const provider = new ElevenLabsProvider({
    apiKey: "test-key",
    voiceId: "voice-123",
    fetchImplementation: async () => new Response(new Uint8Array(), { status: 200 }),
  });

  await assert.rejects(
    provider.synthesize({
      text: "Narasi valid.",
      outputPath: "out/empty.mp3",
    }),
    /empty audio response/i,
  );
});
