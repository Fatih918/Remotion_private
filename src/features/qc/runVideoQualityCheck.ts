import { execFile } from "node:child_process";
import { open, stat, readFile } from "node:fs/promises";
import { promisify } from "node:util";
import { resolve } from "node:path";
import { marketingVideoSchema } from "../../schemas/marketing";
import type { VideoQualityOptions, VideoQualityReport, QualityCheck } from "./contracts";

const executeFile = promisify(execFile);
const FPS_TOLERANCE = 0.01;

type ProbeStream = {
  codec_type?: string;
  codec_name?: string;
  width?: number;
  height?: number;
  r_frame_rate?: string;
  duration?: string;
};
type ProbeResult = {
  streams?: ProbeStream[];
  format?: { duration?: string; size?: string };
};

function addCheck(checks: QualityCheck[], check: QualityCheck): void {
  checks.push(check);
}

function parseRate(value: string | undefined): number | null {
  if (!value) return null;
  const parts = value.split("/");
  if (parts.length === 1) {
    const rate = Number(parts[0]);
    return Number.isFinite(rate) && rate > 0 ? rate : null;
  }
  const numerator = Number(parts[0]);
  const denominator = Number(parts[1]);
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) return null;
  const rate = numerator / denominator;
  return Number.isFinite(rate) && rate > 0 ? rate : null;
}

function getExpectedDurationFrames(props: Record<string, unknown> | null): number | null {
  if (!props) return null;
  const durations = props.voiceoverDurationsInFrames as Record<string, number> | undefined;
  if (durations) return Object.values(durations).reduce((sum, value) => sum + value, 0);
  return null;
}

function validateSubtitleCues(
  checks: QualityCheck[],
  props: Record<string, unknown> | null,
  sceneDurations: Record<string, number> | null,
): void {
  if (!props || !props.subtitles) {
    addCheck(checks, { id: "subtitle-cues", status: "warning", message: "Subtitle props were not supplied; subtitle timing was not checked." });
    return;
  }
  const subtitles = props.subtitles as Record<string, Array<{ startFrame: number; endFrame: number; text: string }>>;
  const sceneNames = ["hook", "problem", "solution", "benefits", "callToAction"];
  const durations = sceneDurations;
  let cueCount = 0;
  const errors: string[] = [];
  for (const scene of sceneNames) {
    const cues = subtitles[scene] ?? [];
    cueCount += cues.length;
    let previousStart = -1;
    for (const [index, cue] of cues.entries()) {
      if (!Number.isInteger(cue.startFrame) || !Number.isInteger(cue.endFrame) ||
          cue.startFrame < 0 || cue.endFrame <= cue.startFrame ||
          (durations !== null && cue.endFrame > durations[scene]) || cue.startFrame < previousStart ||
          !cue.text.trim()) {
        errors.push(`${scene} cue ${index + 1} has invalid timing or text`);
      }
      previousStart = cue.startFrame;
    }
  }
  addCheck(checks, errors.length
    ? { id: "subtitle-cues", status: "failed", message: errors.slice(0, 5).join("; "), actual: errors.length, expected: "all cues within their scene and ordered" }
    : { id: "subtitle-cues", status: sceneDurations ? "passed" : "warning", message: sceneDurations ? "Subtitle cue timing and text are valid." : "Subtitle cue structure is valid; scene duration bounds were not checked because voice-over durations are absent from props.", actual: cueCount });
}

export async function runVideoQualityCheck(options: VideoQualityOptions): Promise<VideoQualityReport> {
  if (!options.videoPath.trim()) throw new Error("Video path is required.");
  const videoPath = resolve(options.videoPath);
  const checks: QualityCheck[] = [];
  let fileSizeBytes = 0;
  let props: Record<string, unknown> | null = null;
  let sceneDurations: Record<string, number> | null = null;

  const fileInfo = await stat(videoPath).catch(() => null);
  if (!fileInfo || !fileInfo.isFile()) {
    addCheck(checks, { id: "file-exists", status: "failed", message: "Video file does not exist or is not a regular file." });
    return { status: "failed", filePath: videoPath, fileSizeBytes: 0, checkedAt: new Date().toISOString(), checks };
  }
  fileSizeBytes = fileInfo.size;
  addCheck(checks, fileSizeBytes > 0
    ? { id: "file-size", status: "passed", message: "Video file is non-empty.", actual: fileSizeBytes }
    : { id: "file-size", status: "failed", message: "Video file is empty.", actual: fileSizeBytes });

  const handle = await open(videoPath, "r");
  try {
    const header = Buffer.alloc(12);
    const { bytesRead } = await handle.read(header, 0, header.length, 0);
    const isMp4 = bytesRead >= 8 && header.toString("ascii", 4, 8) === "ftyp";
    addCheck(checks, isMp4
      ? { id: "mp4-container", status: "passed", message: "MP4 file signature is present." }
      : { id: "mp4-container", status: "failed", message: "File does not contain a valid MP4 ftyp signature." });
  } finally {
    await handle.close();
  }

  if (options.propsPath) {
    try {
      const parsed: unknown = JSON.parse(await readFile(resolve(options.propsPath), "utf8"));
      const validated = marketingVideoSchema.parse(parsed);
      props = validated as unknown as Record<string, unknown>;
      const voiceoverDurations = validated.voiceoverDurationsInFrames;
      sceneDurations = voiceoverDurations ? { ...voiceoverDurations } : null;
      addCheck(checks, { id: "composition-props", status: "passed", message: "Composition props match the marketing video schema." });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Invalid props file.";
      addCheck(checks, { id: "composition-props", status: "failed", message: `Composition props could not be validated: ${message}` });
    }
  } else {
    addCheck(checks, { id: "composition-props", status: "warning", message: "No composition props supplied; duration and subtitle checks are limited." });
  }

  const expectedWidth = options.expectedWidth ?? 720;
  const expectedHeight = options.expectedHeight ?? 1280;
  const expectedFps = options.expectedFps ?? 30;
  const durationTolerance = options.durationToleranceSeconds ?? 1;
  const command = options.ffprobePath ?? process.env.FFPROBE_PATH ?? "ffprobe";
  const runCommand = options.runCommand ?? (async (executable, args) => {
    const result = await executeFile(executable, args, { maxBuffer: 5 * 1024 * 1024, windowsHide: true });
    return result.stdout;
  });

  try {
    const output = await runCommand(command, [
      "-v", "error",
      "-show_entries", "format=duration,size:stream=codec_type,codec_name,width,height,r_frame_rate,duration",
      "-of", "json",
      videoPath,
    ]);
    let probe: ProbeResult;
    try {
      probe = JSON.parse(output) as ProbeResult;
    } catch {
      throw new Error("ffprobe returned invalid JSON.");
    }
    const streams = Array.isArray(probe.streams) ? probe.streams : [];
    const video = streams.find((stream) => stream.codec_type === "video");
    const audio = streams.find((stream) => stream.codec_type === "audio");

    if (!video) {
      addCheck(checks, { id: "video-stream", status: "failed", message: "No video stream was found." });
    } else {
      if (options.expectedVideoCodec) {
        addCheck(checks, video.codec_name === options.expectedVideoCodec
          ? { id: "video-codec", status: "passed", message: "Video codec matches the selected preset.", actual: video.codec_name, expected: options.expectedVideoCodec }
          : { id: "video-codec", status: "failed", message: "Video codec does not match the selected preset.", actual: video.codec_name ?? "unknown", expected: options.expectedVideoCodec });
      }
      addCheck(checks, video.width === expectedWidth && video.height === expectedHeight
        ? { id: "resolution", status: "passed", message: "Video resolution matches the target.", actual: `${video.width}x${video.height}` }
        : { id: "resolution", status: "failed", message: "Video resolution does not match the target.", actual: `${video.width ?? "?"}x${video.height ?? "?"}`, expected: `${expectedWidth}x${expectedHeight}` });
      const fps = parseRate(video.r_frame_rate);
      addCheck(checks, fps !== null && Math.abs(fps - expectedFps) <= FPS_TOLERANCE
        ? { id: "frame-rate", status: "passed", message: "Frame rate matches the target.", actual: fps, expected: expectedFps }
        : { id: "frame-rate", status: "failed", message: "Frame rate does not match the target.", actual: fps ?? "unknown", expected: expectedFps });
    }

    const expectsAudio = Boolean(props?.voiceover);
    if (expectsAudio) {
      addCheck(checks, audio
        ? { id: "audio-stream", status: "passed", message: "Audio stream is present." }
        : { id: "audio-stream", status: "failed", message: "Voice-over props exist but no audio stream was found." });
    } else {
      addCheck(checks, { id: "audio-stream", status: "warning", message: "No voice-over was specified; audio stream presence was not required." });
    }

    const duration = Number(probe.format?.duration);
    const expectedFrames = getExpectedDurationFrames(props);
    if (Number.isFinite(duration) && duration > 0 && expectedFrames !== null) {
      const expectedSeconds = expectedFrames / expectedFps;
      const difference = Math.abs(duration - expectedSeconds);
      addCheck(checks, difference <= durationTolerance
        ? { id: "duration", status: "passed", message: "Video duration is within the configured tolerance.", actual: duration, expected: expectedSeconds }
        : { id: "duration", status: "failed", message: "Video duration differs from the composition duration.", actual: duration, expected: expectedSeconds });
    } else {
      addCheck(checks, { id: "duration", status: "warning", message: "Duration could not be compared with composition props." });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown ffprobe error.";
    const missingExecutable = error instanceof Error && "code" in error && error.code === "ENOENT";
    addCheck(checks, {
      id: "ffprobe",
      status: "failed",
      message: missingExecutable
        ? "ffprobe is required for production QC but is not installed or not on PATH."
        : `ffprobe could not inspect the video: ${message}`,
    });
  }

  const sceneDurationsForSubtitles = sceneDurations;
  validateSubtitleCues(checks, props, sceneDurationsForSubtitles);
  const status = checks.some((check) => check.status === "failed")
    ? "failed"
    : checks.some((check) => check.status === "warning") ? "warning" : "passed";

  return { status, filePath: videoPath, fileSizeBytes, checkedAt: new Date().toISOString(), checks };
}
