const assert = require("node:assert/strict");
const test = require("node:test");

const {
  WhisperSubtitleProvider,
} = require("../.test-build/features/subtitles/WhisperSubtitleProvider.js");

test("converts Whisper segment timestamps into Remotion frames", async () => {
  const provider = new WhisperSubtitleProvider({
    runCommand: async (command, args) => {
      assert.equal(command, "python");
      assert.ok(args.includes("--model"));
      return JSON.stringify({
        segments: [
          { start: 0.25, end: 1.01, text: " Halo semua." },
          { start: 1.1, end: 2.0, text: "Ini contoh." },
        ],
      });
    },
  });

  assert.deepEqual(await provider.transcribe("voice.mp3"), [
    { startFrame: 7, endFrame: 31, text: "Halo semua." },
    { startFrame: 33, endFrame: 60, text: "Ini contoh." },
  ]);
});

test("drops malformed and empty Whisper segments", async () => {
  const provider = new WhisperSubtitleProvider({
    runCommand: async () => JSON.stringify({
      segments: [
        { start: 0, end: 0, text: "invalid duration" },
        { start: -1, end: 1, text: "negative start" },
        { start: 0, end: 1, text: "  " },
        { start: 0.2, end: 0.8, text: "valid" },
      ],
    }),
  });

  assert.deepEqual(await provider.transcribe("voice.mp3"), [
    { startFrame: 6, endFrame: 24, text: "valid" },
  ]);
});

test("rejects empty audio paths without invoking Python", async () => {
  let invoked = false;
  const provider = new WhisperSubtitleProvider({
    runCommand: async () => {
      invoked = true;
      return '{"segments":[]}';
    },
  });

  await assert.rejects(provider.transcribe(" "), /audio path must not be empty/i);
  assert.equal(invoked, false);
});

test("rejects malformed Whisper output", async () => {
  const provider = new WhisperSubtitleProvider({
    runCommand: async () => "not-json",
  });

  await assert.rejects(
    provider.transcribe("voice.mp3"),
    /invalid JSON output/i,
  );
});
