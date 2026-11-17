import { z } from "zod";
import {
  ASSET_KINDS,
  ASSET_LICENSE_STATUSES,
  ASSET_SOURCE_TYPES,
  ASSET_STATES,
} from "../features/assets/contracts";

const backslash = String.fromCharCode(92);

const relativeStoragePathSchema = z
  .string()
  .min(1)
  .max(512)
  .refine(
    (path) =>
      !path.startsWith("/") &&
      !path.startsWith(backslash) &&
      !/^[A-Za-z]:/.test(path) &&
      !path.includes(backslash) &&
      path.split("/").every((segment) => segment.length > 0 && segment !== "." && segment !== ".."),
    "Storage path must be a normalized relative path without traversal segments.",
  );

const assetLicenseSchema = z
  .object({
    status: z.enum(ASSET_LICENSE_STATUSES),
    name: z.string().min(1).max(160).optional(),
    url: z.url().optional(),
    attributionText: z.string().max(1000).optional(),
  })
  .strict();

const assetSourceSchema = z
  .object({
    type: z.enum(ASSET_SOURCE_TYPES),
    name: z.string().min(1).max(160).optional(),
    url: z.url().optional(),
    provider: z.string().min(1).max(120).optional(),
  })
  .strict();

const assetMediaMetadataSchema = z
  .object({
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
    durationSeconds: z.number().positive().optional(),
    frameRate: z.number().positive().optional(),
  })
  .strict()
  .superRefine((media, context) => {
    if ((media.width === undefined) !== (media.height === undefined)) {
      context.addIssue({
        code: "custom",
        message: "Width and height must be provided together.",
      });
    }
  });

const mimeTypeSchema = z
  .string()
  .regex(new RegExp("^[a-z0-9][a-z0-9!#$&^_.+-]*/[a-z0-9][a-z0-9!#$&^_.+-]*$", "i"));

export const assetRecordSchema = z
  .object({
    id: z.string().uuid(),
    kind: z.enum(ASSET_KINDS),
    fileName: z.string().min(1).max(255).refine((name) => !name.includes("/") && !name.includes(backslash), "File name must not contain path separators."),
    storagePath: relativeStoragePathSchema,
    thumbnailPath: relativeStoragePathSchema.optional(),
    mimeType: mimeTypeSchema,
    fileSizeBytes: z.number().int().positive(),
    checksumSha256: z.string().regex(/^[a-f0-9]{64}$/i),
    category: z.string().min(1).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    tags: z.array(z.string().min(1).max(40)).max(30),
    state: z.enum(ASSET_STATES),
    source: assetSourceSchema,
    license: assetLicenseSchema,
    media: assetMediaMetadataSchema,
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .strict()
  .superRefine((asset, context) => {
    if (new Set(asset.tags).size !== asset.tags.length) {
      context.addIssue({
        code: "custom",
        path: ["tags"],
        message: "Asset tags must be unique.",
      });
    }

    if (Date.parse(asset.updatedAt) < Date.parse(asset.createdAt)) {
      context.addIssue({
        code: "custom",
        path: ["updatedAt"],
        message: "updatedAt cannot be earlier than createdAt.",
      });
    }

    if (asset.kind === "image" && asset.media.durationSeconds !== undefined) {
      context.addIssue({
        code: "custom",
        path: ["media", "durationSeconds"],
        message: "Image assets cannot have a duration.",
      });
    }

    if (asset.source.type === "stock" && !asset.source.url) {
      context.addIssue({
        code: "custom",
        path: ["source", "url"],
        message: "Stock assets must include their source URL.",
      });
    }

    if (asset.license.status === "verified" && !asset.license.name) {
      context.addIssue({
        code: "custom",
        path: ["license", "name"],
        message: "Verified licenses must include a license or ownership label.",
      });
    }

    const expectedMimePrefix = {
      image: "image/",
      video: "video/",
      audio: "audio/",
    }[asset.kind];

    if (!asset.mimeType.toLowerCase().startsWith(expectedMimePrefix)) {
      context.addIssue({
        code: "custom",
        path: ["mimeType"],
        message: `MIME type must match asset kind "${asset.kind}".`,
      });
    }
  });

export type ValidatedAssetRecord = z.infer<typeof assetRecordSchema>;
