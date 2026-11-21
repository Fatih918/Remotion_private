import { freemem, totalmem } from "node:os";
import { memoryUsage, pid } from "node:process";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { EdgeTTSProvider } from "../voiceover/EdgeTTSProvider";
import { LocalPythonTTSProvider } from "../voiceover/LocalPythonTTSProvider";
import { WhisperSubtitleProvider } from "../subtitles/WhisperSubtitleProvider";
import { OllamaTextGenerationProvider } from "../ollama/OllamaTextGenerationProvider";
import { ProductionOutputManager } from "../outputs/ProductionOutputManager";
import { FileAssetCatalogRepository } from "../assets/FileAssetCatalogRepository";
import { FileTemplatePresetRepository } from "../templates/FileTemplatePresetRepository";
import { createMarketingVideoBatchHandler } from "./MarketingVideoBatchHandler";
import { RemotionCliRenderer } from "./RemotionCliRenderer";
import { BatchWorker } from "./BatchWorker";
import { SqliteBatchJobQueue } from "./SqliteBatchJobQueue";
import { FileWorkerHeartbeatStore, type WorkerHeartbeatStatus } from "./WorkerHeartbeatStore";
import { runProductionPreflight } from "../dashboard/ProductionPreflight";
import { assertProductionPreflightReady, assertTTSProviderReady } from "./WorkerPreflightGate";

function requiredPath(name: string, fallback: string): string {
  const value = process.env[name]?.trim() || fallback;
  return value;
}

const queuePath = requiredPath("BATCH_QUEUE_DB", "data/batch-jobs.sqlite");
const presetDirectory = requiredPath("TEMPLATE_PRESET_DIR", "data/templates");
const outputDirectory = requiredPath("PRODUCTION_OUTPUT_DIR", "data/outputs");
const assetCatalogDirectory = requiredPath("ASSET_CATALOG_DIR", "data/assets/catalog");
const assetRoot = requiredPath("ASSET_ROOT", "data/assets/library");
const publicDirectory = requiredPath("PUBLIC_DIR", "public");
const workspaceDirectory = requiredPath("BATCH_WORKSPACE_DIR", "out/batch-jobs");
const heartbeatPath = requiredPath("BATCH_WORKER_STATUS_FILE", "data/worker-status.json");
const workerId = process.env.BATCH_WORKER_ID?.trim() || undefined;
const pollIntervalMs = Number(process.env.BATCH_POLL_INTERVAL_MS ?? 1_000);
const leaseMs = Number(process.env.BATCH_LEASE_MS ?? 60_000);
const minAvailableMemoryMb = Number(process.env.BATCH_MIN_AVAILABLE_MEMORY_MB ?? 1_536);
const minAvailableDiskMb = Number(process.env.BATCH_MIN_FREE_DISK_MB ?? 1_024);

if (!Number.isSafeInteger(pollIntervalMs) || pollIntervalMs < 50) {
  throw new Error("BATCH_POLL_INTERVAL_MS must be an integer >= 50.");
}
if (!Number.isSafeInteger(leaseMs) || leaseMs < 1_000) {
  throw new Error("BATCH_LEASE_MS must be an integer >= 1000.");
}
if (!Number.isSafeInteger(minAvailableMemoryMb) || minAvailableMemoryMb < 0 || minAvailableMemoryMb > 1_048_576) {
  throw new Error("BATCH_MIN_AVAILABLE_MEMORY_MB must be an integer between 0 and 1048576.");
}
if (!Number.isSafeInteger(minAvailableDiskMb) || minAvailableDiskMb < 0 || minAvailableDiskMb > 1_048_576) {
  throw new Error("BATCH_MIN_FREE_DISK_MB must be an integer between 0 and 1048576.");
}

const diskProbePaths = [...new Set([
  resolve(workspaceDirectory),
  resolve(outputDirectory),
  resolve(publicDirectory, "voiceover", "batch"),
])];
for (const directory of diskProbePaths) {
  mkdirSync(directory, { recursive: true });
}

const queue = new SqliteBatchJobQueue(queuePath, { maxConcurrent: 1 });
const presets = new FileTemplatePresetRepository(presetDirectory);
const outputManager = new ProductionOutputManager(outputDirectory);
const assetCatalog = new FileAssetCatalogRepository(assetCatalogDirectory);
const renderer = new RemotionCliRenderer({
  projectRoot: process.cwd(),
  entryFile: process.env.REMOTION_ENTRY_FILE ?? "src/index.ts",
});

let productionPreflightReport: Awaited<ReturnType<typeof runProductionPreflight>> | undefined;

const marketingVideoHandler = createMarketingVideoBatchHandler({
  textProvider: new OllamaTextGenerationProvider({
    baseUrl: process.env.OLLAMA_BASE_URL,
    model: process.env.OLLAMA_MODEL ?? "qwen3:1.7b",
  }),
  voiceoverProvider: new EdgeTTSProvider({
    voice: process.env.EDGE_TTS_VOICE ?? "id-ID-ArdiNeural",
    lang: process.env.EDGE_TTS_LANG ?? "id-ID",
  }),
  assertTTSProviderReady: (providerId) => {
    if (!productionPreflightReport) {
      throw new Error("Production preflight has not completed; refusing to start a TTS job.");
    }
    assertTTSProviderReady(productionPreflightReport, providerId);
  },
  voiceoverProviders: {
    edge: new EdgeTTSProvider({
      voice: process.env.EDGE_TTS_VOICE ?? "id-ID-ArdiNeural",
      lang: process.env.EDGE_TTS_LANG ?? "id-ID",
    }),
    coqui: new LocalPythonTTSProvider({
      backend: "coqui",
      pythonExecutable: process.env.COQUI_PYTHON ?? "python",
      scriptPath: process.env.LOCAL_TTS_SCRIPT ?? "scripts/local_tts_bridge.py",
      model: process.env.COQUI_MODEL ?? "tts_models/multilingual/multi-dataset/xtts_v2",
      language: process.env.COQUI_LANGUAGE ?? "id",
      referenceAudio: process.env.COQUI_REFERENCE_AUDIO,
    }),
    pocket: new LocalPythonTTSProvider({
      backend: "pocket",
      pythonExecutable: process.env.POCKET_TTS_PYTHON ?? "python",
      scriptPath: process.env.LOCAL_TTS_SCRIPT ?? "scripts/local_tts_bridge.py",
      configPath: process.env.POCKET_TTS_CONFIG,
      referenceAudio: process.env.POCKET_TTS_REFERENCE_AUDIO,
    }),
  },
  subtitleProvider: new WhisperSubtitleProvider({
    pythonExecutable: process.env.PYTHON ?? "python",
    model: process.env.WHISPER_MODEL ?? "base",
    scriptPath: process.env.WHISPER_SCRIPT ?? "scripts/transcribe_audio.py",
  }),
  presets,
  outputManager,
  assetCatalog,
  assetRoot,
  renderVideo: (request) => renderer.render(request),
  publicDirectory,
  workspaceDirectory,
});

const worker = new BatchWorker({
  queue,
  handlers: { "marketing-video": marketingVideoHandler },
  workerId,
  pollIntervalMs,
  leaseMs,
  minAvailableMemoryMb,
  getAvailableMemoryBytes: freemem,
  onResourceWait: (availableMb, requiredMb) => {
    process.stderr.write(`[batch-worker] Waiting for memory: ${availableMb} MB available; ${requiredMb} MB required.\n`);
  },
  minAvailableDiskMb,
  diskPaths: diskProbePaths,
  onDiskSpaceWait: (path, availableMb, requiredMb) => {
    process.stderr.write(`[batch-worker] Waiting for disk space at "${path}": ${availableMb} MB available; ${requiredMb} MB required.\n`);
  },
  onError: (error) => {
    const message = error instanceof Error ? error.stack ?? error.message : String(error);
    process.stderr.write(`[batch-worker] ${message}\n`);
  },
});

const heartbeatStore = new FileWorkerHeartbeatStore(heartbeatPath);
const startedAt = new Date().toISOString();
let heartbeatWrite = Promise.resolve();

function writeHeartbeat(status: WorkerHeartbeatStatus): Promise<void> {
  const usage = memoryUsage();
  const snapshot = {
    workerId: worker.id,
    processId: pid,
    status,
    startedAt,
    lastHeartbeatAt: new Date().toISOString(),
    memory: {
      rssBytes: usage.rss,
      heapUsedBytes: usage.heapUsed,
      systemFreeBytes: freemem(),
      systemTotalBytes: totalmem(),
    },
  };
  heartbeatWrite = heartbeatWrite.catch(() => undefined).then(() => heartbeatStore.write(snapshot));
  return heartbeatWrite;
}

process.stdout.write(`[batch-worker] System memory: ${Math.round(totalmem() / (1024 * 1024))} MB total; admission threshold: ${minAvailableMemoryMb} MB free.\n`);
process.stdout.write(`[batch-worker] Disk admission threshold: ${minAvailableDiskMb} MB free on: ${diskProbePaths.join(", ")}.\n`);
process.stdout.write(`[batch-worker] Heartbeat file: ${resolve(heartbeatPath)}.\n`);

let shuttingDown = false;
const shutdown = () => {
  if (shuttingDown) return;
  shuttingDown = true;
  process.stdout.write("[batch-worker] Shutdown requested; waiting for the active job to finish.\n");
  void writeHeartbeat("stopping").catch((error: unknown) => {
    process.stderr.write(`[batch-worker] Heartbeat write failed: ${error instanceof Error ? error.message : String(error)}\n`);
  });
  worker.stop();
};
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);

void (async () => {
  let heartbeatTimer: NodeJS.Timeout | undefined;
  try {
    process.stdout.write("[batch-worker] Running production preflight before accepting jobs...\\n");
    const preflight = await runProductionPreflight({ projectRoot: process.cwd() });
    productionPreflightReport = preflight;
    for (const item of preflight.checks) {
      process.stdout.write(`[preflight] ${item.status.toUpperCase()} ${item.label}: ${item.message}\\n`);
    }
    assertProductionPreflightReady(preflight);
    process.stdout.write("[batch-worker] Production preflight passed; worker is accepting jobs.\\n");
    await writeHeartbeat("running");
    heartbeatTimer = setInterval(() => {
      void writeHeartbeat(shuttingDown ? "stopping" : "running").catch((error: unknown) => {
        process.stderr.write(`[batch-worker] Heartbeat write failed: ${error instanceof Error ? error.message : String(error)}\n`);
      });
    }, 5_000);
    await worker.start();
  } catch (error) {
    process.stderr.write(`[batch-worker] Fatal error: ${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
    process.exitCode = 1;
  } finally {
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    try {
      await writeHeartbeat("stopped");
    } catch (error) {
      process.stderr.write(`[batch-worker] Could not write stopped heartbeat: ${error instanceof Error ? error.message : String(error)}\n`);
    }
    queue.close();
    process.stdout.write("[batch-worker] Stopped.\n");
  }
})();
