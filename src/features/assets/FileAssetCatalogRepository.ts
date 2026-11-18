import { randomUUID } from "node:crypto";
import { lstat, mkdir, opendir, readFile, rename, rm, writeFile, link } from "node:fs/promises";
import path from "node:path";
import { assetRecordSchema } from "../../schemas/asset";
import type { AssetKind, AssetLicenseStatus, AssetRecord, AssetState } from "./contracts";

export type AssetSearchFilters = {
  query?: string;
  checksumSha256?: string;
  kind?: AssetKind;
  state?: AssetState;
  category?: string;
  licenseStatus?: AssetLicenseStatus;
  tags?: string[];
  limit?: number;
  offset?: number;
};

export type AssetSearchResult = {
  items: AssetRecord[];
  total: number;
  limit: number;
  offset: number;
};

export class FileAssetCatalogRepository {
  private readonly catalogDirectory: string;

  constructor(catalogDirectory: string) {
    this.catalogDirectory = path.resolve(catalogDirectory);
  }

  private async ensureDirectory(): Promise<void> {
    await mkdir(this.catalogDirectory, { recursive: true });
    const directoryStat = await lstat(this.catalogDirectory);
    if (!directoryStat.isDirectory() || directoryStat.isSymbolicLink()) {
      throw new Error("Asset catalog path must be a real directory.");
    }
  }

  private recordPath(id: string): string {
    const validatedId = assetRecordSchema.shape.id.parse(id);
    return path.join(this.catalogDirectory, `${validatedId}.json`);
  }

  private async readRecord(filePath: string): Promise<AssetRecord> {
    const fileStat = await lstat(filePath);
    if (!fileStat.isFile() || fileStat.isSymbolicLink()) {
      throw new Error("Asset catalog entries must be regular files.");
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(await readFile(filePath, "utf8"));
    } catch (error) {
      const wrappedError = new Error(`Unable to read asset catalog record at ${filePath}.`);
      (wrappedError as Error & { cause?: unknown }).cause = error;
      throw wrappedError;
    }

    const record = assetRecordSchema.parse(parsedJson);
    if (path.basename(filePath) !== `${record.id}.json`) {
      throw new Error("Asset catalog filename does not match its record ID.");
    }
    return record;
  }

  private async writeAtomic(record: AssetRecord, createOnly: boolean): Promise<void> {
    await this.ensureDirectory();
    const destination = this.recordPath(record.id);
    const temporaryPath = path.join(
      this.catalogDirectory,
      `.${record.id}.${randomUUID()}.tmp`,
    );
    await writeFile(temporaryPath, `${JSON.stringify(record, null, 2)}\n`, {
      encoding: "utf8",
      flag: "wx",
    });

    try {
      if (createOnly) {
        await link(temporaryPath, destination);
        await rm(temporaryPath, { force: true });
      } else {
        await rename(temporaryPath, destination);
      }
    } catch (error) {
      await rm(temporaryPath, { force: true });
      if (createOnly) {
        const wrappedError = new Error(
          `Asset record "${record.id}" already exists or cannot be created.`,
        );
        (wrappedError as Error & { cause?: unknown }).cause = error;
        throw wrappedError;
      }
      throw error;
    }
  }

  async create(input: AssetRecord): Promise<AssetRecord> {
    const record = assetRecordSchema.parse(input);
    await this.writeAtomic(record, true);
    return record;
  }

  async update(input: AssetRecord): Promise<AssetRecord> {
    const record = assetRecordSchema.parse(input);
    const existing = await this.getById(record.id);
    if (!existing) {
      throw new Error(`Asset record "${record.id}" does not exist.`);
    }
    await this.writeAtomic(record, false);
    return record;
  }

  async getById(id: string): Promise<AssetRecord | null> {
    await this.ensureDirectory();
    const filePath = this.recordPath(id);
    try {
      return await this.readRecord(filePath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async search(filters: AssetSearchFilters = {}): Promise<AssetSearchResult> {
    await this.ensureDirectory();
    const limit = filters.limit ?? 50;
    const offset = filters.offset ?? 0;
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) {
      throw new Error("Asset search limit must be an integer between 1 and 500.");
    }
    if (!Number.isSafeInteger(offset) || offset < 0) {
      throw new Error("Asset search offset must be a non-negative integer.");
    }

    const records: AssetRecord[] = [];
    const directory = await opendir(this.catalogDirectory);
    for await (const entry of directory) {
      if (!entry.name.endsWith(".json")) continue;
      const filePath = path.join(this.catalogDirectory, entry.name);
      records.push(await this.readRecord(filePath));
    }

    const normalizedQuery = filters.query?.trim().toLocaleLowerCase();
    const requiredTags = filters.tags?.map((tag) => tag.toLocaleLowerCase()) ?? [];
    const filtered = records
      .filter((record) => {
        if (filters.checksumSha256 && record.checksumSha256 !== filters.checksumSha256) return false;
        if (filters.kind && record.kind !== filters.kind) return false;
        if (filters.state && record.state !== filters.state) return false;
        if (filters.category && record.category !== filters.category) return false;
        if (filters.licenseStatus && record.license.status !== filters.licenseStatus) return false;
        const recordTags = new Set(record.tags.map((tag) => tag.toLocaleLowerCase()));
        if (!requiredTags.every((tag) => recordTags.has(tag))) return false;
        if (normalizedQuery) {
          const searchableText = [
            record.fileName,
            record.category,
            ...record.tags,
          ].join(" ").toLocaleLowerCase();
          if (!searchableText.includes(normalizedQuery)) return false;
        }
        return true;
      })
      .sort((left, right) => {
        const byUpdated = right.updatedAt.localeCompare(left.updatedAt);
        return byUpdated || left.id.localeCompare(right.id);
      });

    return {
      items: filtered.slice(offset, offset + limit),
      total: filtered.length,
      limit,
      offset,
    };
  }
}
