import type { ProductionPreflightReport } from "../dashboard/ProductionPreflight";
import type { TTSProviderId } from "../voiceover/contracts";

const REQUIRED_WORKER_CHECKS = [
  { id: "ffmpeg", label: "FFmpeg" },
  { id: "ffprobe", label: "FFprobe" },
  { id: "remotion", label: "Remotion runtime" },
  { id: "ollama", label: "Ollama" },
  { id: "whisper", label: "Whisper" },
] as const;

export function assertProductionPreflightReady(report: ProductionPreflightReport): void {
  const blocked = REQUIRED_WORKER_CHECKS.flatMap(({ id, label }) => {
    const item = report.checks.find((candidate) => candidate.id === id);
    if (!item) return [{ label, message: "Required preflight check is missing." }];
    return item.status === "blocked" ? [{ label: item.label, message: item.message }] : [];
  });

  if (blocked.length === 0) return;

  const details = blocked.map((item) => `- ${item.label}: ${item.message}`).join("\n");
  throw new Error(
    `Production preflight blocked worker startup (${blocked.length} blocking check(s)):\n${details}\nResolve the blocking checks, then restart the worker.`,
  );
}

export function assertTTSProviderReady(
  report: ProductionPreflightReport,
  providerId: TTSProviderId,
): void {
  const checkId = providerId === "pocket" ? "pocket-tts" : providerId === "edge" ? "edge-tts" : undefined;
  if (!checkId) {
    throw new Error(`TTS provider "${providerId}" is not enabled for production jobs.`);
  }

  const item = report.checks.find((candidate) => candidate.id === checkId);
  if (!item) {
    throw new Error(`TTS provider "${providerId}" has no matching production preflight check.`);
  }

  if (providerId === "edge") {
    if (item.status === "blocked" || item.status === "not-configured") {
      throw new Error(`TTS provider "edge" is not ready: ${item.message}`);
    }
    return;
  }

  if (item.status !== "ready") {
    throw new Error(`${item.label} is not ready: ${item.message}`);
  }
}
