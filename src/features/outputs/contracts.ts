import { z } from "zod";

export const OUTPUT_QC_STATUSES = ["not-run", "passed", "warning", "failed"] as const;

const safeSlug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const uuid = z.string().uuid();

export const productionOutputSchema = z.object({
  id: uuid,
  jobId: uuid,
  presetId: safeSlug,
  compositionId: z.string().min(1).max(80).regex(/^[A-Za-z][A-Za-z0-9_-]*$/),
  fileName: z.string().min(1).max(255).refine((value) => !value.includes("/") && !value.includes(String.fromCharCode(92))),
  relativePath: z.string().min(1).max(512).refine((value) =>
    !value.startsWith("/") &&
    !value.startsWith(String.fromCharCode(92)) &&
    !/^[A-Za-z]:/.test(value) &&
    !value.includes(String.fromCharCode(92)) &&
    value.split("/").every((part) => part.length > 0 && part !== "." && part !== ".."),
  ),
  mimeType: z.enum(["video/mp4", "video/webm", "video/quicktime", "video/x-matroska"]),
  fileSizeBytes: z.number().int().positive(),
  checksumSha256: z.string().regex(/^[a-f0-9]{64}$/),
  qcStatus: z.enum(OUTPUT_QC_STATUSES),
  createdAt: z.iso.datetime(),
}).strict();

export type ProductionOutput = z.infer<typeof productionOutputSchema>;
export type OutputQcStatus = (typeof OUTPUT_QC_STATUSES)[number];
