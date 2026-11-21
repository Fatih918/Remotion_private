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
        results: [{
          segments: [
            { start: 0.25, end: 1.01, text: " Halo semua." },
            { start: 1.1, end: 2.0, text: "Ini contoh." },
          ],
        }],
      });
    },
  });

  assert.deepEqual(await provider.transcribe("voice.mp3"), [
    { startFrame: 7, endFrame: 31, text: "Halo semua." },
    { startFrame: 33, endFrame: 60, text: "Ini contoh." },
  ]);
});

test("transcribes multiple audio files in one Python process", async () => {
  let invocationCount = 0;
  const provider = new WhisperSubtitleProvider({
    runCommand: async (_command, args) => {
      invocationCount += 1;
      assert.equal(args.filter((value) => value === "--input").length, 1);
      return JSON.stringify({
        results: [
          { segments: [{ start: 0, end: 0.5, text: "First scene" }] },
          { segments: [{ start: 0.5, end: 1, text: "Second scene" }] },
        ],
      });
    },
  });

  const result = await provider.transcribeMany(["one.mp3", "two.mp3"]);
  assert.equal(invocationCount, 1);
  assert.equal(result.length, 2);
  assert.equal(result[0][0].text, "First scene");
  assert.equal(result[1][0].text, "Second scene");
});

test("drops malformed and empty Whisper segments", async () => {
  const provider = new WhisperSubtitleProvider({
    runCommand: async () => JSON.stringify({
      results: [{
        segments: [
          { start: 0, end: 0, text: "invalid duration" },
          { start: -1, end: 1, text: "negative start" },
          { start: 0, end: 1, text: "  " },
          { start: 0.2, end: 0.8, text: "valid" },
        ],
      }],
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
      return '{"results":[]}';
    },
  });

  await assert.rejects(provider.transcribe(" "), /audio paths must not be empty/i);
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

test("rejects a result count that differs from the input count", async () => {
  const provider = new WhisperSubtitleProvider({
    runCommand: async () => JSON.stringify({ results: [] }),
  });

  await assert.rejects(
    provider.transcribe("voice.mp3"),
    /result count does not match/i,
  );
});


test("forwards the job AbortSignal to the Whisper process runner", async () => {
  const controller = new AbortController();
  let receivedSignal;
  const provider = new WhisperSubtitleProvider({
    runCommand: async (_command, _args, signal) => {
      receivedSignal = signal;
      return JSON.stringify({ results: [{ segments: [] }] });
    },
  });

  await provider.transcribeMany(["voice.mp3"], controller.signal);
  assert.equal(receivedSignal, controller.signal);
});

test("does not start Whisper when the job is already aborted", async () => {
  const controller = new AbortController();
  controller.abort();
  let invoked = false;
  const provider = new WhisperSubtitleProvider({
    runCommand: async () => {
      invoked = true;
      return JSON.stringify({ results: [] });
    },
  });

  await assert.rejects(provider.transcribeMany(["voice.mp3"], controller.signal), /abort/i);
  assert.equal(invoked, false);
});
