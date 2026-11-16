const assert = require("node:assert/strict");
const test = require("node:test");
const { mkdtemp, readFile, rm, writeFile } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join } = require("node:path");

const { EdgeTtsProvider } = require("../.test-build/features/voiceover/EdgeTtsProvider.js");

test("runs Edge TTS with the configured Indonesian voice and output path", async () => {
  const directory = await mkdtemp(join(tmpdir(), "remotion-voiceover-"));
  const outputPath = join(directory, "nested", "voiceover.mp3");
  let receivedCommand = "";
  let receivedArgs = [];

  try {
    const provider = new EdgeTtsProvider({
      pythonCommand: "python-test",
      voice: "id-ID-ArdiNeural",
      runCommand: async (command, args) => {
        receivedCommand = command;
        receivedArgs = args;
        const target = args[args.indexOf("--write-media") + 1];
        await writeFile(target, Buffer.from("fake-mp3"));
      },
    });

    await provider.synthesize({
      text: "  Halo, ini contoh narasi.  ",
      outputPath,
    });

    assert.equal(receivedCommand, "python-test");
    assert.deepEqual(receivedArgs.slice(0, 5), [
      "-m",
      "edge_tts",
      "--text",
      "Halo, ini contoh narasi.",
      "--voice",
    ]);
    assert.equal(receivedArgs[5], "id-ID-ArdiNeural");
    assert.equal(receivedArgs[6], "--write-media");
    assert.equal(receivedArgs[7], outputPath);
    assert.equal((await readFile(outputPath)).toString(), "fake-mp3");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("rejects empty narration before starting the command", async () => {
  let commandCalled = false;
  const provider = new EdgeTtsProvider({
    runCommand: async () => {
      commandCalled = true;
    },
  });

  await assert.rejects(
    provider.synthesize({ text: "   ", outputPath: "out/audio.mp3" }),
    /must not be empty/i,
  );
  assert.equal(commandCalled, false);
});

test("rejects when the command does not create an audio file", async () => {
  const directory = await mkdtemp(join(tmpdir(), "remotion-voiceover-"));

  try {
    const provider = new EdgeTtsProvider({
      runCommand: async () => {},
    });

    await assert.rejects(
      provider.synthesize({
        text: "Narasi valid.",
        outputPath: join(directory, "missing.mp3"),
      }),
      /without creating the audio file/i,
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("propagates Edge TTS command failures", async () => {
  const provider = new EdgeTtsProvider({
    runCommand: async () => {
      throw new Error("Python is not installed.");
    },
  });

  await assert.rejects(
    provider.synthesize({
      text: "Narasi valid.",
      outputPath: "out/audio.mp3",
    }),
    /Python is not installed/i,
  );
});
