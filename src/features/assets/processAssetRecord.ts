import { lstat, mkdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { AssetRecord } from "./contracts";
import type { FileAssetCatalogRepository } from "./FileAssetCatalogRepository";

const executeFile = promisify(execFile);

type ProbeStream = {
  codec_type?: string;
  width?: number;
  height?: number;
  duration?: string;
  avg_frame_rate?: string;
  r_frame_rate?: string;
};
type ProbeResult = { streams?: ProbeStream[]; format?: { duration?: string } };

export type AssetProcessingOptions = {
  assetRoot: string;
  thumbnailRoot: string;
  ffprobePath?: string;
  ffmpegPath?: string;
  runCommand?: (command: string, args: string[]) => Promise<string>;
};

function resolveInside(root: string, relativePath: string): string {
  const resolvedRoot = path.resolve(root);
  const resolvedPath = path.resolve(resolvedRoot, relativePath);
  if (!resolvedPath.startsWith(resolvedRoot + path.sep)) {
    throw new Error("Asset processing path escaped its configured root.");
  }
  return resolvedPath;
}

function parseRate(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const [numerator, denominator = "1"] = value.split("/");
  const top = Number(numerator);
  const bottom = Number(denominator);
  const rate = top / bottom;
  return Number.isFinite(rate) && rate > 0 ? rate : undefined;
}

function positive(value: number | undefined): number | undefined {
  return value !== undefined && Number.isFinite(value) && value > 0 ? value : undefined;
}

export async function processAssetRecord(
  record: AssetRecord,
  options: AssetProcessingOptions,
): Promise<AssetRecord> {
  const sourcePath = resolveInside(options.assetRoot, record.storagePath);
  const sourceStat = await lstat(sourcePath);
  if (!sourceStat.isFile() || sourceStat.isSymbolicLink()) {
    throw new Error("Asset processing source must be a regular file.");
  }

  const runCommand = options.runCommand ?? (async (command, args) => {
    const result = await executeFile(command, args, {
      maxBuffer: 5 * 1024 * 1024,
      windowsHide: true,
    });
    return result.stdout;
  });
  const probeOutput = await runCommand(options.ffprobePath ?? process.env.FFPROBE_PATH ?? "ffprobe", [
    "-v", "error", "-show_entries",
    "stream=codec_type,width,height,duration,avg_frame_rate,r_frame_rate:format=duration",
    "-of", "json", sourcePath,
  ]);

  let probe: ProbeResult;
  try {
    probe = JSON.parse(probeOutput) as ProbeResult;
  } catch {
    throw new Error("ffprobe returned invalid JSON while processing the asset.");
  }

  const streams = Array.isArray(probe.streams) ? probe.streams : [];
  const visualStream = streams.find((stream) => stream.codec_type === "video");
  const audioStream = streams.find((stream) => stream.codec_type === "audio");
  const duration = record.kind === "image"
    ? undefined
    : positive(Number(visualStream?.duration ?? audioStream?.duration ?? probe.format?.duration));
  const media: AssetRecord["media"] = {
    ...(positive(visualStream?.width) ? { width: Math.floor(visualStream!.width!) } : {}),
    ...(positive(visualStream?.height) ? { height: Math.floor(visualStream!.height!) } : {}),
    ...(duration ? { durationSeconds: duration } : {}),
    ...(parseRate(visualStream?.avg_frame_rate ?? visualStream?.r_frame_rate)
      ? { frameRate: parseRate(visualStream?.avg_frame_rate ?? visualStream?.r_frame_rate) }
      : {}),
  };

  let thumbnailPath: string | undefined;
  if (record.kind !== "audio" && visualStream) {
    const thumbnailDirectory = path.resolve(options.thumbnailRoot);
    await mkdir(thumbnailDirectory, { recursive: true });
    const finalPath = path.join(thumbnailDirectory, `${record.id}.jpg`);
    const temporaryPath = path.join(thumbnailDirectory, `.${record.id}.tmp.jpg`);
    const args = ["-y"];
    if (record.kind === "video" && duration) args.push("-ss", String(Math.min(duration / 2, 30)));
    args.push("-i", sourcePath, "-frames:v", "1", "-vf", "scale=640:640:force_original_aspect_ratio=decrease", temporaryPath);
    try {
      await runCommand(options.ffmpegPath ?? process.env.FFMPEG_PATH ?? "ffmpeg", args);
      const thumbnailStat = await stat(temporaryPath);
      if (!thumbnailStat.isFile() || thumbnailStat.size === 0) {
        throw new Error("FFmpeg produced an empty asset thumbnail.");
      }
      await rename(temporaryPath, finalPath);
      thumbnailPath = path.relative(thumbnailDirectory, finalPath).split(path.sep).join("/");
    } catch (error) {
      await rm(temporaryPath, { force: true });
      throw error;
    }
  }

  return {
    ...record,
    media,
    ...(thumbnailPath ? { thumbnailPath } : {}),
    updatedAt: new Date().toISOString(),
  };
}

export async function processAndUpdateAsset(
  record: AssetRecord,
  catalog: Pick<FileAssetCatalogRepository, "update">,
  options: AssetProcessingOptions,
): Promise<AssetRecord> {
  const processed = await processAssetRecord(record, options);
  return catalog.update(processed);
}
