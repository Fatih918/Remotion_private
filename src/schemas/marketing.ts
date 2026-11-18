import { z } from "zod";

const subtitleCueSchema = z.object({
  startFrame: z.number().int().nonnegative(),
  endFrame: z.number().int().positive(),
  text: z.string().min(1),
});

const subtitleTracksSchema = z.object({
  hook: z.array(subtitleCueSchema),
  problem: z.array(subtitleCueSchema),
  solution: z.array(subtitleCueSchema),
  benefits: z.array(subtitleCueSchema),
  callToAction: z.array(subtitleCueSchema),
});

const voiceoverFilesSchema = z.object({
  hook: z.string().min(1),
  problem: z.string().min(1),
  solution: z.string().min(1),
  benefits: z.string().min(1),
  callToAction: z.string().min(1),
});

const visualAssetSchema = z.object({
  src: z.string().min(1),
  kind: z.enum(["image", "video"]),
  assetId: z.string().uuid(),
});

const sceneVisualsSchema = z.object({
  hook: visualAssetSchema.optional(),
  problem: visualAssetSchema.optional(),
  solution: visualAssetSchema.optional(),
  benefits: visualAssetSchema.optional(),
  callToAction: visualAssetSchema.optional(),
}).strict();

const voiceoverDurationsSchema = z.object({
  hook: z.number().int().positive(),
  problem: z.number().int().positive(),
  solution: z.number().int().positive(),
  benefits: z.number().int().positive(),
  callToAction: z.number().int().positive(),
});

export const marketingVideoSchema = z.object({
  brandName: z.string().min(1).max(60),
  productName: z.string().min(1).max(100),
  hook: z.string().min(1).max(180),
  problem: z.string().min(1).max(240),
  solution: z.string().min(1).max(240),
  benefits: z.array(z.string().min(1).max(120)).min(1).max(3),
  callToAction: z.string().min(1).max(120),
  price: z.string().max(60).optional(),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  backgroundColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  textColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  voiceover: voiceoverFilesSchema.optional(),
  visuals: sceneVisualsSchema.optional(),
  subtitles: subtitleTracksSchema.optional(),
  voiceoverDurationsInFrames: voiceoverDurationsSchema.optional(),
});

export type MarketingVideoProps = z.infer<typeof marketingVideoSchema>;
