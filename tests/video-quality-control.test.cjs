const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { runVideoQualityCheck } = require("../.test-build/features/qc/runVideoQualityCheck.js");

const props = {
  brandName: "Test Brand",
  productName: "Test Product",
  hook: "Hook",
  problem: "Problem",
  solution: "Solution",
  benefits: ["One benefit"],
  callToAction: "Buy now",
  accentColor: "#FF8800",
  backgroundColor: "#111111",
  textColor: "#FFFFFF",
  voiceover: {
    hook: "voiceover/hook.mp3",
    problem: "voiceover/problem.mp3",
    solution: "voiceover/solution.mp3",
    benefits: "voiceover/benefits.mp3",
    callToAction: "voiceover/callToAction.mp3",
  },
  voiceoverDurationsInFrames: {
    hook: 30, problem: 30, solution: 30, benefits: 30, callToAction: 30,
  },
  subtitles: {
    hook: [{ startFrame: 0, endFrame: 20, text: "Hook subtitle" }],
    problem: [], solution: [], benefits: [], callToAction: [],
  },
};

const validProbe = JSON.stringify({
  streams: [
    { codec_type: "video", codec_name: "h264", width: 720, height: 1280, r_frame_rate: "30/1", duration: "5.0" },
    { codec_type: "audio", duration: "5.0" },
  ],
  format: { duration: "5.0", size: "120000" },
});

async function withFiles(callback) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "remotion-qc-"));
  const videoPath = path.join(directory, "video.mp4");
  const propsPath = path.join(directory, "props.json");
  await fs.writeFile(videoPath, Buffer.concat([Buffer.from([0,0,0,24]), Buffer.from("ftypisom"), Buffer.alloc(32)]));
  await fs.writeFile(propsPath, JSON.stringify(props));
  try { await callback({ directory, videoPath, propsPath }); }
  finally { await fs.rm(directory, { recursive: true, force: true }); }
}

test("passes a valid MP4 with expected resolution, FPS, audio, duration, and subtitles", async () => {
  await withFiles(async ({ videoPath, propsPath }) => {
    const report = await runVideoQualityCheck({
      videoPath, propsPath,
      runCommand: async () => validProbe,
    });
    assert.equal(report.status, "passed");
    assert.ok(report.checks.every((check) => check.status === "passed"));
  });
});

test("fails when video resolution does not match the target", async () => {
  await withFiles(async ({ videoPath, propsPath }) => {
    const probe = JSON.stringify({
      streams: [{ codec_type: "video", width: 1920, height: 1080, r_frame_rate: "30/1" },
        { codec_type: "audio" }],
      format: { duration: "5.0" },
    });
    const report = await runVideoQualityCheck({ videoPath, propsPath, runCommand: async () => probe });
    assert.equal(report.status, "failed");
    assert.equal(report.checks.find((check) => check.id === "resolution").status, "failed");
  });
});

test("fails QC when ffprobe is unavailable because deep validation is mandatory", async () => {
  await withFiles(async ({ videoPath, propsPath }) => {
    const error = new Error("not found");
    error.code = "ENOENT";
    const report = await runVideoQualityCheck({
      videoPath, propsPath,
      runCommand: async () => { throw error; },
    });
    assert.equal(report.status, "failed");
    assert.equal(report.checks.find((check) => check.id === "ffprobe").status, "failed");
    assert.match(report.checks.find((check) => check.id === "ffprobe").message, /required for production QC/);
  });
});


test("fails when the rendered video codec does not match the selected preset", async () => {
  await withFiles(async ({ videoPath, propsPath }) => {
    const probe = JSON.stringify({
      streams: [
        { codec_type: "video", codec_name: "hevc", width: 720, height: 1280, r_frame_rate: "30/1" },
        { codec_type: "audio" },
      ],
      format: { duration: "5.0" },
    });
    const report = await runVideoQualityCheck({
      videoPath, propsPath, expectedVideoCodec: "h264",
      runCommand: async () => probe,
    });
    assert.equal(report.status, "failed");
    assert.equal(report.checks.find((check) => check.id === "video-codec").status, "failed");
  });
});

test("fails subtitle cues that exceed measured scene duration", async () => {
  await withFiles(async ({ videoPath, propsPath, directory }) => {
    const invalidProps = { ...props, subtitles: { ...props.subtitles, hook: [
      { startFrame: 0, endFrame: 31, text: "Too long" },
    ] } };
    await fs.writeFile(propsPath, JSON.stringify(invalidProps));
    const report = await runVideoQualityCheck({ videoPath, propsPath, runCommand: async () => validProbe });
    assert.equal(report.status, "failed");
    assert.equal(report.checks.find((check) => check.id === "subtitle-cues").status, "failed");
  });
});

test("fails when the requested video file does not exist", async () => {
  const report = await runVideoQualityCheck({ videoPath: path.join(os.tmpdir(), "missing-qc-video.mp4") });
  assert.equal(report.status, "failed");
  assert.equal(report.checks[0].id, "file-exists");
});


test("requests codec_name from ffprobe when validating the expected video codec", async () => {
  await withFiles(async ({ videoPath, propsPath }) => {
    let receivedArgs;
    const report = await runVideoQualityCheck({
      videoPath, propsPath, expectedVideoCodec: "h264",
      runCommand: async (_executable, args) => {
        receivedArgs = args;
        return validProbe;
      },
    });
    assert.ok(receivedArgs.includes("format=duration,size:stream=codec_type,codec_name,width,height,r_frame_rate,duration"));
    const codecCheck = report.checks.find((check) => check.id === "video-codec");
    assert.equal(codecCheck.status, "passed");
    assert.equal(codecCheck.actual, "h264");
    assert.equal(codecCheck.expected, "h264");
  });
});
