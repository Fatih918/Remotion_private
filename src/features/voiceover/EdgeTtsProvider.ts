import { spawn } from "node:child_process";
import { mkdir, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type {
  TextToSpeechProvider,
  TextToSpeechRequest,
} from "./contracts";

type CommandRunner = (
  command: string,
  args: string[],
) => Promise<void>;

type EdgeTtsProviderOptions = {
  pythonCommand?: string;
  voice?: string;
  runCommand?: CommandRunner;
};

const runCommand: CommandRunner = (command, args) =>
  new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, { stdio: "inherit" });

    child.once("error", reject);
    child.once("close", (code) => {
      if (code === 0) {
        resolvePromise();
        return;
      }

      reject(
        new Error(
          `Edge TTS process exited with code ${code ?? "unknown"}.`,
        ),
      );
    });
  });

export class EdgeTtsProvider implements TextToSpeechProvider {
  private readonly pythonCommand: string;
  private readonly voice: string;
  private readonly execute: CommandRunner;

  constructor(options: EdgeTtsProviderOptions = {}) {
    this.pythonCommand = options.pythonCommand ?? "python";
    this.voice = options.voice ?? "id-ID-GadisNeural";
    this.execute = options.runCommand ?? runCommand;
  }

  async synthesize(request: TextToSpeechRequest): Promise<void> {
    const text = request.text.trim();

    if (!text) {
      throw new Error("Voice-over text must not be empty.");
    }

    if (!request.outputPath.trim()) {
      throw new Error("Voice-over output path must not be empty.");
    }

    const outputPath = resolve(request.outputPath);
    await mkdir(dirname(outputPath), { recursive: true });

    await this.execute(this.pythonCommand, [
      "-m",
      "edge_tts",
      "--text",
      text,
      "--voice",
      this.voice,
      "--write-media",
      outputPath,
    ]);

    let outputStats;

    try {
      outputStats = await stat(outputPath);
    } catch {
      throw new Error(
        `Edge TTS completed without creating the audio file: ${outputPath}`,
      );
    }

    if (!outputStats.isFile() || outputStats.size === 0) {
      throw new Error(
        `Edge TTS created an empty or invalid audio file: ${outputPath}`,
      );
    }
  }
}
