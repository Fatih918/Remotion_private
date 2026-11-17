import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { copyFile, lstat, mkdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { assetRecordSchema } from "../../schemas/asset";
import type { AssetRecord } from "./contracts";
import { scanAssetDirectory, type ScannedAssetFile } from "./scanAssetDirectory";

export type ImportAssetOptions = {
  assetRoot: string;
  category?: string;
  tags?: string[];
  now?: Date;
};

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

export async function importAssetFile(
  scannedFile: ScannedAssetFile,
  options: ImportAssetOptions,
): Promise<AssetRecord> {
  const sourceStat = await lstat(scannedFile.sourcePath);
  if (!sourceStat.isFile() || sourceStat.isSymbolicLink()) {
    throw new Error("Asset source must be a regular file, not a symlink.");
  }

  const currentFiles = await scanAssetDirectory(path.dirname(scannedFile.sourcePath), {
    maxFiles: 10000,
  });
  const currentFile = currentFiles.find(
    (candidate) => candidate.sourcePath === scannedFile.sourcePath,
  );

  if (
    !currentFile ||
    currentFile.fileSizeBytes !== scannedFile.fileSizeBytes ||
    currentFile.checksumSha256 !== scannedFile.checksumSha256 ||
    currentFile.kind !== scannedFile.kind ||
    currentFile.mimeType !== scannedFile.mimeType
  ) {
    throw new Error("Asset source changed after scanning; scan it again before importing.");
  }

  const id = randomUUID();
  const extension = path.extname(scannedFile.fileName).toLowerCase();
  const storagePath = `${scannedFile.kind}/${id}${extension}`;
  const root = path.resolve(options.assetRoot);
  const destination = path.resolve(root, storagePath);
  if (!destination.startsWith(root + path.sep)) {
    throw new Error("Resolved asset destination escaped the asset root.");
  }

  const timestamp = (options.now ?? new Date()).toISOString();
  const record = assetRecordSchema.parse({
    id,
    kind: scannedFile.kind,
    fileName: scannedFile.fileName,
    storagePath,
    mimeType: scannedFile.mimeType,
    fileSizeBytes: scannedFile.fileSizeBytes,
    checksumSha256: scannedFile.checksumSha256,
    category: options.category ?? "uncategorized",
    tags: options.tags ?? [],
    state: "available",
    source: { type: "uploaded" },
    license: { status: "unknown" },
    media: {},
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  await mkdir(path.dirname(destination), { recursive: true });
  const temporaryDestination = `${destination}.tmp`;
  try {
    await copyFile(scannedFile.sourcePath, temporaryDestination);
    const copiedStat = await stat(temporaryDestination);
    const copiedChecksum = await checksumFile(temporaryDestination);
    if (
      copiedStat.size !== scannedFile.fileSizeBytes ||
      copiedChecksum !== scannedFile.checksumSha256
    ) {
      throw new Error("Copied asset does not match the scanned source.");
    }
    await rename(temporaryDestination, destination);
  } catch (error) {
    await rm(temporaryDestination, { force: true });
    throw error;
  }

  return record;
}
