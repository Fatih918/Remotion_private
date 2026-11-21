import { spawn } from "node:child_process";
import { mkdir, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type { TextToSpeechProvider, TextToSpeechRequest } from "./contracts";

export type LocalTTSBackend = "coqui" | "pocket";

export type LocalPythonTTSProviderOptions = {
  backend: LocalTTSBackend;
  pythonExecutable: string;
  scriptPath?: string;
  model?: string;
  language?: string;
  referenceAudio?: string;
  configPath?: string;
  timeoutMs?: number;
};

export class LocalPythonTTSProvider implements TextToSpeechProvider {
  readonly fileExtension = ".wav" as const;
  private readonly options: Required<Pick<LocalPythonTTSProviderOptions, "backend" | "pythonExecutable" | "scriptPath" | "timeoutMs">> & LocalPythonTTSProviderOptions;

  constructor(options: LocalPythonTTSProviderOptions) {
    this.options = {
      ...options,
      scriptPath: options.scriptPath ?? "scripts/local_tts_bridge.py",
      timeoutMs: options.timeoutMs ?? 10 * 60_000,
    };
  }

  async synthesize(request: TextToSpeechRequest): Promise<void> {
    request.signal?.throwIfAborted();
    const text = request.text.trim();
    if (!text) throw new Error("Voice-over text must not be empty.");
    if (!request.outputPath.trim()) throw new Error("Voice-over output path must not be empty.");
    if (!this.options.referenceAudio?.trim()) {
      throw new Error(`${this.options.backend} TTS requires a configured reference voice audio file.`);
    }

    const outputPath = resolve(request.outputPath);
    await mkdir(dirname(outputPath), { recursive: true });
    request.signal?.throwIfAborted();
    const args = [
      resolve(this.options.scriptPath),
      "--backend", this.options.backend,
      "--text", text,
      "--output", outputPath,
      "--reference-audio", resolve(this.options.referenceAudio),
    ];
    if (this.options.model?.trim()) args.push("--model", this.options.model.trim());
    if (this.options.language?.trim()) args.push("--language", this.options.language.trim());
    if (this.options.configPath?.trim()) args.push("--config", resolve(this.options.configPath));

    await new Promise<void>((resolvePromise, reject) => {
      const child = spawn(this.options.pythonExecutable, args, {
        cwd: process.cwd(),
        windowsHide: true,
        shell: false,
        stdio: ["ignore", "pipe", "pipe"],
        ...(request.signal ? { signal: request.signal } : {}),
      });
      let stdout = "";
      let stderr = "";
      let settled = false;
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (error) reject(error);
        else resolvePromise();
      };
      const timer = setTimeout(() => {
        child.kill();
        finish(new Error(`${this.options.backend} TTS exceeded its ${this.options.timeoutMs}ms timeout.`));
      }, this.options.timeoutMs);
      child.stdout.setEncoding("utf8");
      child.stderr.setEncoding("utf8");
      child.stdout.on("data", (chunk: string) => { stdout = (stdout + chunk).slice(-8_000); });
      child.stderr.on("data", (chunk: string) => { stderr = (stderr + chunk).slice(-8_000); });
      child.once("error", (error) => {
        finish(request.signal?.aborted
          ? new Error(`${this.options.backend} TTS was cancelled.`)
          : new Error(`Could not start ${this.options.backend} TTS Python process: ${error.message}`));
      });
      child.once("close", (code) => {
        if (request.signal?.aborted) {
          finish(new Error(`${this.options.backend} TTS was cancelled.`));
        } else if (code !== 0) {
          finish(new Error(`${this.options.backend} TTS failed (exit ${code}). ${stderr.trim() || stdout.trim()}`));
        } else {
          finish();
        }
      });
    });

    request.signal?.throwIfAborted();
    const outputStats = await stat(outputPath);
    if (!outputStats.isFile() || outputStats.size === 0) {
      throw new Error(`${this.options.backend} TTS output is empty or invalid: ${outputPath}`);
    }
  }
}
