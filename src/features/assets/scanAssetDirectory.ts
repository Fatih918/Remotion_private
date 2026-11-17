import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { lstat, opendir } from "node:fs/promises";
import path from "node:path";
import type { AssetKind } from "./contracts";

const MIME_BY_EXTENSION: Record<string, { kind: AssetKind; mimeType: string }> = {
  ".jpg": { kind: "image", mimeType: "image/jpeg" },
  ".jpeg": { kind: "image", mimeType: "image/jpeg" },
  ".png": { kind: "image", mimeType: "image/png" },
  ".webp": { kind: "image", mimeType: "image/webp" },
  ".gif": { kind: "image", mimeType: "image/gif" },
  ".mp4": { kind: "video", mimeType: "video/mp4" },
  ".mov": { kind: "video", mimeType: "video/quicktime" },
  ".webm": { kind: "video", mimeType: "video/webm" },
  ".mkv": { kind: "video", mimeType: "video/x-matroska" },
  ".mp3": { kind: "audio", mimeType: "audio/mpeg" },
  ".wav": { kind: "audio", mimeType: "audio/wav" },
  ".m4a": { kind: "audio", mimeType: "audio/mp4" },
  ".aac": { kind: "audio", mimeType: "audio/aac" },
  ".ogg": { kind: "audio", mimeType: "audio/ogg" },
};

export type ScannedAssetFile = {
  sourcePath: string;
  relativeSourcePath: string;
  fileName: string;
  kind: AssetKind;
  mimeType: string;
  fileSizeBytes: number;
  checksumSha256: string;
};

export type ScanAssetDirectoryOptions = {
  maxFileSizeBytes?: number;
  maxFiles?: number;
};

const DEFAULT_MAX_FILE_SIZE_BYTES = 1024 * 1024 * 1024;
const DEFAULT_MAX_FILES = 5000;

async function checksumFile(filePath: string): Promise<string> {
  const hash = createHash("sha256");
  await new Promise<void>((resolve, reject) => {
    const stream = createReadStream(filePath);
    stream.on("data", (chunk: Buffer) => hash.update(chunk));
    stream.on("error", reject);
    stream.on("end", resolve);
  });
  return hash.digest("hex");
}

export async function scanAssetDirectory(
  directoryPath: string,
  options: ScanAssetDirectoryOptions = {},
): Promise<ScannedAssetFile[]> {
  const root = path.resolve(directoryPath);
  const rootStat = await lstat(root);
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) {
    throw new Error("Asset scan root must be a real directory.");
  }

  const maxFileSizeBytes = options.maxFileSizeBytes ?? DEFAULT_MAX_FILE_SIZE_BYTES;
  const maxFiles = options.maxFiles ?? DEFAULT_MAX_FILES;
  if (!Number.isSafeInteger(maxFileSizeBytes) || maxFileSizeBytes <= 0) {
    throw new Error("maxFileSizeBytes must be a positive safe integer.");
  }
  if (!Number.isSafeInteger(maxFiles) || maxFiles <= 0) {
    throw new Error("maxFiles must be a positive safe integer.");
  }

  const results: ScannedAssetFile[] = [];

  async function visit(currentDirectory: string): Promise<void> {
    const directory = await opendir(currentDirectory);
    for await (const entry of directory) {
      if (entry.name.startsWith(".")) continue;

      const absolutePath = path.join(currentDirectory, entry.name);
      const entryStat = await lstat(absolutePath);
      if (entryStat.isSymbolicLink()) continue;

      if (entryStat.isDirectory()) {
        await visit(absolutePath);
        continue;
      }
      if (!entryStat.isFile()) continue;

      const mediaType = MIME_BY_EXTENSION[path.extname(entry.name).toLowerCase()];
      if (!mediaType || entryStat.size <= 0 || entryStat.size > maxFileSizeBytes) continue;
      if (results.length >= maxFiles) {
        throw new Error(`Asset scan exceeded the maximum of ${maxFiles} supported files.`);
      }

      results.push({
        sourcePath: absolutePath,
        relativeSourcePath: path.relative(root, absolutePath).split(path.sep).join("/"),
        fileName: entry.name,
        kind: mediaType.kind,
        mimeType: mediaType.mimeType,
        fileSizeBytes: entryStat.size,
        checksumSha256: await checksumFile(absolutePath),
      });
    }
  }

  await visit(root);
  return results.sort((left, right) =>
    left.relativeSourcePath.localeCompare(right.relativeSourcePath),
  );
}
