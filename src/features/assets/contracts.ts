export const ASSET_KINDS = ["image", "video", "audio"] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];

export const ASSET_STATES = [
  "available",
  "missing",
  "archived",
  "quarantined",
] as const;
export type AssetState = (typeof ASSET_STATES)[number];

export const ASSET_LICENSE_STATUSES = [
  "verified",
  "unknown",
  "restricted",
] as const;
export type AssetLicenseStatus = (typeof ASSET_LICENSE_STATUSES)[number];

export const ASSET_SOURCE_TYPES = [
  "uploaded",
  "generated",
  "stock",
] as const;
export type AssetSourceType = (typeof ASSET_SOURCE_TYPES)[number];

export type AssetLicense = {
  status: AssetLicenseStatus;
  name?: string;
  url?: string;
  attributionText?: string;
};

export type AssetSource = {
  type: AssetSourceType;
  name?: string;
  url?: string;
  provider?: string;
};

export type AssetMediaMetadata = {
  width?: number;
  height?: number;
  durationSeconds?: number;
  frameRate?: number;
};

export type AssetRecord = {
  id: string;
  kind: AssetKind;
  fileName: string;
  storagePath: string;
  thumbnailPath?: string;
  mimeType: string;
  fileSizeBytes: number;
  checksumSha256: string;
  category: string;
  tags: string[];
  state: AssetState;
  source: AssetSource;
  license: AssetLicense;
  media: AssetMediaMetadata;
  createdAt: string;
  updatedAt: string;
};
