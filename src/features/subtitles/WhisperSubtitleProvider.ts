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

type WhisperResult = {
  segments: WhisperSegment[];
};

type WhisperSubtitleProviderOptions = {
  pythonExecutable?: string;
  model?: string;
  scriptPath?: string;
  runCommand?: (command: string, args: string[]) => Promise<string>;
};

export class WhisperSubtitleProvider {
  private readonly pythonExecutable: string;
  private readonly model: string;
  private readonly scriptPath: string;
  private readonly runCommand: (command: string, args: string[]) => Promise<string>;

  constructor(options: WhisperSubtitleProviderOptions = {}) {
    this.pythonExecutable = options.pythonExecutable ?? process.env.PYTHON ?? "python";
    this.model = options.model ?? "base";
    this.scriptPath = resolve(
      options.scriptPath ?? "scripts/transcribe_audio.py",
    );
    this.runCommand =
      options.runCommand ??
      (async (command, args) => {
        const result = await executeFile(command, args, {
          maxBuffer: 10 * 1024 * 1024,
          windowsHide: true,
        });
        return result.stdout;
      });
  }

  async transcribe(audioPath: string): Promise<SubtitleCue[]> {
    if (!audioPath.trim()) {
      throw new Error("Whisper audio path must not be empty.");
    }

    const output = await this.runCommand(this.pythonExecutable, [
      this.scriptPath,
      "--input",
      resolve(audioPath),
      "--model",
      this.model,
    ]);

    let parsed: unknown;
    try {
      parsed = JSON.parse(output);
    } catch {
      throw new Error("Whisper returned invalid JSON output.");
    }

    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !("segments" in parsed) ||
      !Array.isArray(parsed.segments)
    ) {
      throw new Error("Whisper output must contain a segments array.");
    }

    return (parsed as WhisperResult).segments.flatMap((segment) => {
      const text = segment.text.trim();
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
  }
}
