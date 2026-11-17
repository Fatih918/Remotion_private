import type { AssetKind, AssetRecord } from "./contracts";
import type { AssetSearchFilters, AssetSearchResult } from "./FileAssetCatalogRepository";

export type AssetCatalogReader = {
  search(filters?: AssetSearchFilters): Promise<AssetSearchResult>;
};

export type AssetOrientation = "landscape" | "portrait" | "square" | "any";
export type AssetLicensePolicy = "verified-only" | "allow-unknown";

export type AssetSelectionRequest = {
  kind: AssetKind;
  category?: string;
  requiredTags?: string[];
  orientation?: AssetOrientation;
  minWidth?: number;
  minHeight?: number;
  minDurationSeconds?: number;
  maxDurationSeconds?: number;
  targetDurationSeconds?: number;
  licensePolicy?: AssetLicensePolicy;
  limit?: number;
};

export type AssetSelectionCandidate = {
  asset: AssetRecord;
  score: number;
  matchedTags: string[];
  reasons: string[];
};

export type AssetSelectionResult = {
  selected: AssetSelectionCandidate | null;
  alternatives: AssetSelectionCandidate[];
  scannedCount: number;
  eligibleCount: number;
};

const PAGE_SIZE = 500;

function validateRequest(request: AssetSelectionRequest): void {
  const positiveFields: (keyof AssetSelectionRequest)[] = [
    "minWidth",
    "minHeight",
    "minDurationSeconds",
    "maxDurationSeconds",
    "targetDurationSeconds",
  ];
  for (const field of positiveFields) {
    const value = request[field];
    if (value !== undefined && (typeof value !== "number" || !Number.isFinite(value) || value <= 0)) {
      throw new Error(`Asset selection ${field} must be a positive finite number.`);
    }
  }
  if (
    request.minDurationSeconds !== undefined &&
    request.maxDurationSeconds !== undefined &&
    request.minDurationSeconds > request.maxDurationSeconds
  ) {
    throw new Error("Asset selection minimum duration cannot exceed maximum duration.");
  }
  if (request.limit !== undefined && (!Number.isSafeInteger(request.limit) || request.limit < 1 || request.limit > 100)) {
    throw new Error("Asset selection limit must be an integer between 1 and 100.");
  }
  if (request.requiredTags?.some((tag) => !tag.trim())) {
    throw new Error("Required asset tags cannot be empty.");
  }
}

function orientationOf(asset: AssetRecord): Exclude<AssetOrientation, "any"> | null {
  const { width, height } = asset.media;
  if (width === undefined || height === undefined) return null;
  const ratio = width / height;
  if (ratio > 1.1) return "landscape";
  if (ratio < 0.9) return "portrait";
  return "square";
}

function rankCandidate(
  asset: AssetRecord,
  request: AssetSelectionRequest,
): AssetSelectionCandidate {
  const requiredTags = [...new Set((request.requiredTags ?? []).map((tag) => tag.toLocaleLowerCase()))];
  const assetTags = new Set(asset.tags.map((tag) => tag.toLocaleLowerCase()));
  const matchedTags = requiredTags.filter((tag) => assetTags.has(tag));
  const reasons: string[] = [];
  let score = 0;

  if (request.category && asset.category === request.category) {
    score += 100;
    reasons.push("category match (+100)");
  }
  if (matchedTags.length > 0) {
    score += matchedTags.length * 25;
    reasons.push(`${matchedTags.length} tag match(es) (+${matchedTags.length * 25})`);
  }

  if (asset.media.width !== undefined && asset.media.height !== undefined) {
    const pixels = asset.media.width * asset.media.height;
    const resolutionScore = Math.min(20, Math.floor(Math.log2(Math.max(1, pixels / 307200)) * 4) + 10);
    score += Math.max(0, resolutionScore);
    reasons.push(`resolution score (+${Math.max(0, resolutionScore)})`);
  }
  if (request.targetDurationSeconds !== undefined && asset.media.durationSeconds !== undefined) {
    const difference = Math.abs(asset.media.durationSeconds - request.targetDurationSeconds);
    const durationScore = Math.max(0, 10 - Math.round((difference / request.targetDurationSeconds) * 10));
    score += durationScore;
    reasons.push(`duration proximity (+${durationScore})`);
  }

  return { asset, score, matchedTags, reasons };
}

export async function selectAssets(
  catalog: AssetCatalogReader,
  request: AssetSelectionRequest,
): Promise<AssetSelectionResult> {
  validateRequest(request);

  const records: AssetRecord[] = [];
  let offset = 0;
  let total = 0;
  do {
    const page = await catalog.search({
      kind: request.kind,
      state: "available",
      category: request.category,
      licenseStatus: request.licensePolicy === "allow-unknown" ? undefined : "verified",
      limit: PAGE_SIZE,
      offset,
    });
    records.push(...page.items);
    total = page.total;
    offset += page.items.length;
    if (page.items.length === 0) break;
  } while (offset < total);

  const requiredTags = [...new Set((request.requiredTags ?? []).map((tag) => tag.toLocaleLowerCase()))];
  const eligible = records.filter((asset) => {
    if (asset.license.status === "restricted") return false;
    const assetTags = new Set(asset.tags.map((tag) => tag.toLocaleLowerCase()));
    if (!requiredTags.every((tag) => assetTags.has(tag))) return false;
    if (request.licensePolicy !== "allow-unknown" && asset.license.status !== "verified") return false;
    if (request.minWidth !== undefined && (asset.media.width ?? 0) < request.minWidth) return false;
    if (request.minHeight !== undefined && (asset.media.height ?? 0) < request.minHeight) return false;
    if (
      request.minDurationSeconds !== undefined &&
      (asset.media.durationSeconds === undefined || asset.media.durationSeconds < request.minDurationSeconds)
    ) return false;
    if (
      request.maxDurationSeconds !== undefined &&
      (asset.media.durationSeconds === undefined || asset.media.durationSeconds > request.maxDurationSeconds)
    ) return false;
    if (request.orientation && request.orientation !== "any" && orientationOf(asset) !== request.orientation) return false;
    return true;
  });

  const ranked = eligible
    .map((asset) => rankCandidate(asset, request))
    .sort((left, right) =>
      right.score - left.score ||
      right.asset.updatedAt.localeCompare(left.asset.updatedAt) ||
      left.asset.id.localeCompare(right.asset.id),
    );

  const alternatives = ranked.slice(0, request.limit ?? 5);
  return {
    selected: alternatives[0] ?? null,
    alternatives,
    scannedCount: records.length,
    eligibleCount: eligible.length,
  };
}
