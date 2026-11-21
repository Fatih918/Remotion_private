import { access } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";

const executeFile = promisify(execFile);

export type PreflightCheckStatus = "ready" | "blocked" | "warning" | "not-configured";
export type PreflightCheck = {
  id: string;
  label: string;
  status: PreflightCheckStatus;
  message: string;
};
export type ProductionPreflightReport = {
  checkedAt: string;
  status: "ready" | "ready-with-warnings" | "blocked";
  summary: { ready: number; blocked: number; warning: number; notConfigured: number };
  checks: PreflightCheck[];
};

export type ProductionPreflightOptions = {
  projectRoot?: string;
  ollamaBaseUrl?: string;
  ollamaModel?: string;
  whisperPython?: string;
  whisperModel?: string;
  whisperScript?: string;
  pocketPython?: string;
  pocketConfig?: string;
  pocketReferenceAudio?: string;
  localTtsScript?: string;
  ffmpegPath?: string;
  ffprobePath?: string;
  runCommand?: (command: string, args: string[], timeoutMs: number) => Promise<string>;
  fetch?: (url: string, init: { signal: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;
  fileExists?: (filePath: string) => Promise<boolean>;
};

type OllamaTagsResponse = { models?: Array<{ name?: unknown }> };

const defaultRunCommand = async (command: string, args: string[], timeoutMs: number): Promise<string> => {
  const result = await executeFile(command, args, { timeout: timeoutMs, windowsHide: true, maxBuffer: 1024 * 1024 });
  return result.stdout;
};

const defaultFetch: NonNullable<ProductionPreflightOptions["fetch"]> = async (url, init) => {
  const response = await fetch(url, init);
  return response;
};

const defaultFileExists = async (filePath: string): Promise<boolean> => {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
};

function check(
  id: string,
  label: string,
  status: PreflightCheckStatus,
  message: string,
): PreflightCheck {
  return { id, label, status, message };
}

export async function runProductionPreflight(
  options: ProductionPreflightOptions = {},
): Promise<ProductionPreflightReport> {
  const root = path.resolve(options.projectRoot ?? process.cwd());
  const runCommand = options.runCommand ?? defaultRunCommand;
  const fetchImpl = options.fetch ?? defaultFetch;
  const fileExists = options.fileExists ?? defaultFileExists;
  const checks: PreflightCheck[] = [];

  const [ffmpeg, ffprobe, entry, remotionPackage, whisperScript, localTtsScript] = await Promise.all([
    runCommand(options.ffmpegPath ?? process.env.FFMPEG_PATH ?? "ffmpeg", ["-version"], 5_000).then(() => true).catch(() => false),
    runCommand(options.ffprobePath ?? process.env.FFPROBE_PATH ?? "ffprobe", ["-version"], 5_000).then(() => true).catch(() => false),
    fileExists(path.resolve(root, process.env.REMOTION_ENTRY_FILE ?? "src/index.ts")),
    fileExists(path.resolve(root, "node_modules/@remotion/cli/package.json")),
    fileExists(path.resolve(root, options.whisperScript ?? process.env.WHISPER_SCRIPT ?? "scripts/transcribe_audio.py")),
    fileExists(path.resolve(root, options.localTtsScript ?? process.env.LOCAL_TTS_SCRIPT ?? "scripts/local_tts_bridge.py")),
  ]);

  checks.push(check("ffmpeg", "FFmpeg", ffmpeg ? "ready" : "blocked", ffmpeg ? "Executable responds to -version." : "FFmpeg is unavailable. Install it or set FFMPEG_PATH."));
  checks.push(check("ffprobe", "FFprobe", ffprobe ? "ready" : "blocked", ffprobe ? "Executable responds to -version." : "FFprobe is unavailable. Install it or set FFPROBE_PATH."));
  checks.push(check("remotion", "Remotion runtime", entry && remotionPackage ? "ready" : "blocked",
    entry && remotionPackage ? "Composition entry and @remotion/cli package are present." : "Missing src/index.ts or @remotion/cli. Restore the project dependencies and entry file."));

  let ollamaBaseUrl = options.ollamaBaseUrl ?? process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434";
  while (ollamaBaseUrl.endsWith("/")) ollamaBaseUrl = ollamaBaseUrl.slice(0, -1);
  const ollamaModel = options.ollamaModel ?? process.env.OLLAMA_MODEL ?? "qwen3:1.7b";
  try {
    const response = await fetchImpl(`${ollamaBaseUrl}/api/tags`, { signal: AbortSignal.timeout(3_000) });
    if (!response.ok) {
      checks.push(check("ollama", "Ollama", "blocked", `Ollama returned HTTP ${response.status} from /api/tags.`));
    } else {
      const payload = await response.json() as OllamaTagsResponse;
      const models = Array.isArray(payload.models) ? payload.models : [];
      const modelNames = models.flatMap((model) => typeof model.name === "string" ? [model.name] : []);
      const found = modelNames.includes(ollamaModel);
      checks.push(check("ollama", "Ollama", found ? "ready" : "blocked",
        found ? `Service is reachable and model ${ollamaModel} is installed.` : `Service is reachable, but model ${ollamaModel} is not installed. Available: ${modelNames.join(", ") || "none"}.`));
    }
  } catch {
    checks.push(check("ollama", "Ollama", "blocked", `Cannot reach ${ollamaBaseUrl}. Start Ollama and verify OLLAMA_BASE_URL.`));
  }

  const python = options.whisperPython ?? process.env.PYTHON ?? "python";
  const whisperModel = options.whisperModel ?? process.env.WHISPER_MODEL ?? "base";
  if (!whisperScript) {
    checks.push(check("whisper", "Whisper subtitles", "blocked", "Transcription script is missing."));
  } else {
    const moduleProbe = "import importlib.util,json; names=['faster_whisper','whisper']; print(json.dumps({name: importlib.util.find_spec(name) is not None for name in names}))";
    try {
      const output = await runCommand(python, ["-c", moduleProbe], 8_000);
      const modules = JSON.parse(output.trim()) as Record<string, boolean>;
      const installed = Boolean(modules.faster_whisper || modules.whisper);
      checks.push(check("whisper", "Whisper subtitles", installed ? "ready" : "blocked",
        installed ? `Python environment has Whisper installed (model: ${whisperModel}).` : `No supported Whisper package found in the Python environment selected by PYTHON (${python}).`));
    } catch {
      checks.push(check("whisper", "Whisper subtitles", "blocked", `Could not inspect Whisper dependencies using ${python}. Check PYTHON and install faster-whisper or openai-whisper.`));
    }
  }

  const pocketPython = options.pocketPython ?? process.env.POCKET_TTS_PYTHON ?? "python";
  const pocketConfig = options.pocketConfig ?? process.env.POCKET_TTS_CONFIG;
  const pocketReference = options.pocketReferenceAudio ?? process.env.POCKET_TTS_REFERENCE_AUDIO;
  if (!pocketConfig || !pocketReference) {
    checks.push(check("pocket-tts", "Pocket TTS", "not-configured", "Set POCKET_TTS_CONFIG and POCKET_TTS_REFERENCE_AUDIO to enable the local Pocket TTS provider."));
  } else if (!localTtsScript) {
    checks.push(check("pocket-tts", "Pocket TTS", "blocked", "Local TTS bridge script is missing."));
  } else {
    const [configExists, referenceExists] = await Promise.all([
      fileExists(path.resolve(root, pocketConfig)),
      fileExists(path.resolve(root, pocketReference)),
    ]);
    if (!configExists || !referenceExists) {
      checks.push(check("pocket-tts", "Pocket TTS", "blocked", `Pocket model config or reference audio is missing (Python: ${pocketPython}).`));
    } else {
      const moduleProbe = "import importlib.util,json; names=['pocket_tts','scipy','numpy']; print(json.dumps({name: importlib.util.find_spec(name) is not None for name in names}))";
      try {
        const output = await runCommand(pocketPython, ["-c", moduleProbe], 8_000);
        const modules = JSON.parse(output.trim()) as Record<string, boolean>;
        const missing = ["pocket_tts", "scipy", "numpy"].filter((name) => !modules[name]);
        checks.push(check("pocket-tts", "Pocket TTS", missing.length ? "blocked" : "ready",
          missing.length ? `Missing Python modules in ${pocketPython}: ${missing.join(", ")}.` : "Python modules, model config, reference audio, and bridge script are present."));
      } catch {
        checks.push(check("pocket-tts", "Pocket TTS", "blocked", `Could not inspect Pocket TTS dependencies using ${pocketPython}.`));
      }
    }
  }

  checks.push(check("edge-tts", "Edge TTS", "warning", "Online synthesis is not probed. A real job still requires internet access and Edge TTS service availability."));
  const summary = {
    ready: checks.filter((item) => item.status === "ready").length,
    blocked: checks.filter((item) => item.status === "blocked").length,
    warning: checks.filter((item) => item.status === "warning").length,
    notConfigured: checks.filter((item) => item.status === "not-configured").length,
  };
  return {
    checkedAt: new Date().toISOString(),
    status: summary.blocked > 0 ? "blocked" : summary.warning + summary.notConfigured > 0 ? "ready-with-warnings" : "ready",
    summary,
    checks,
  };
}
