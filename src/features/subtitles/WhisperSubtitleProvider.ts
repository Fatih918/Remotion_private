import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { resolve } from "node:path";
import type { SubtitleCue } from "./contracts";

const executeFile = promisify(execFile);
const FPS = 30;

type WhisperSegment = {
  start: number;
  end: number;
  text: string;
};

type WhisperBatchResult = {
  results: Array<{ segments: WhisperSegment[] }>;
};

type WhisperSubtitleProviderOptions = {
  pythonExecutable?: string;
  model?: string;
  scriptPath?: string;
  runCommand?: (command: string, args: string[], signal?: AbortSignal) => Promise<string>;
};

export class WhisperSubtitleProvider {
  private readonly pythonExecutable: string;
  private readonly model: string;
  private readonly scriptPath: string;
  private readonly runCommand: (command: string, args: string[], signal?: AbortSignal) => Promise<string>;

  constructor(options: WhisperSubtitleProviderOptions = {}) {
    this.pythonExecutable = options.pythonExecutable ?? process.env.PYTHON ?? "python";
    this.model = options.model ?? "base";
    this.scriptPath = resolve(options.scriptPath ?? "scripts/transcribe_audio.py");
    this.runCommand =
      options.runCommand ??
      (async (command, args, signal) => {
        const result = await executeFile(command, args, {
          maxBuffer: 10 * 1024 * 1024,
          windowsHide: true,
          ...(signal ? { signal } : {}),
        });
        return result.stdout;
      });
  }

  async transcribe(audioPath: string, signal?: AbortSignal): Promise<SubtitleCue[]> {
    const [result] = await this.transcribeMany([audioPath], signal);
    return result;
  }

  async transcribeMany(audioPaths: string[], signal?: AbortSignal): Promise<SubtitleCue[][]> {
    signal?.throwIfAborted();
    if (audioPaths.length === 0) {
      throw new Error("Whisper requires at least one audio path.");
    }
    if (audioPaths.some((audioPath) => !audioPath.trim())) {
      throw new Error("Whisper audio paths must not be empty.");
    }

    const output = await this.runCommand(this.pythonExecutable, [
      this.scriptPath,
      "--input",
      ...audioPaths.map((audioPath) => resolve(audioPath)),
      "--model",
      this.model,
    ], signal);

    signal?.throwIfAborted();
    let parsed: unknown;
    try {
      parsed = JSON.parse(output);
    } catch {
      throw new Error("Whisper returned invalid JSON output.");
    }

    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !("results" in parsed) ||
      !Array.isArray(parsed.results)
    ) {
      throw new Error("Whisper output must contain a results array.");
    }

    const results = (parsed as WhisperBatchResult).results;
    if (results.length !== audioPaths.length) {
      throw new Error("Whisper result count does not match the audio input count.");
    }

    return results.map(({ segments }) => {
      if (!Array.isArray(segments)) {
        throw new Error("Each Whisper result must contain a segments array.");
      }

      return segments.flatMap((segment) => {
        const text = typeof segment.text === "string" ? segment.text.trim() : "";
        if (
          !text ||
          !Number.isFinite(segment.start) ||
          !Number.isFinite(segment.end) ||
          segment.start < 0 ||
          segment.end <= segment.start
        ) {
          return [];
        }

        const startFrame = Math.max(0, Math.floor(segment.start * FPS));
        const endFrame = Math.max(startFrame + 1, Math.ceil(segment.end * FPS));
        return [{ startFrame, endFrame, text }];
      });
    });
  }
}
