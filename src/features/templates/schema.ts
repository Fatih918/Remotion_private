import { z } from "zod";

const hexColorSchema = z.string().regex(/^#[0-9a-f]{6}$/i, "Color must be a six-digit hex value.");

export const templatePresetSchema = z.object({
  id: z.string().min(2).max(64).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  compositionId: z.string().min(1).max(100).regex(/^[A-Za-z0-9_-]+$/),
  format: z.object({
    width: z.number().int().min(240).max(7680),
    height: z.number().int().min(240).max(7680),
    fps: z.number().int().min(1).max(120),
  }).strict(),
  render: z.object({
    codec: z.enum(["h264", "h265", "vp8", "vp9"]),
    concurrency: z.number().int().min(1).max(4).default(1),
  }).strict(),
  style: z.object({
    accentColor: hexColorSchema,
    backgroundColor: hexColorSchema,
    textColor: hexColorSchema,
  }).strict(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
}).strict().superRefine((preset, context) => {
  if (preset.updatedAt < preset.createdAt) {
    context.addIssue({ code: "custom", path: ["updatedAt"], message: "updatedAt cannot be earlier than createdAt." });
  }
});

export type TemplatePreset = z.infer<typeof templatePresetSchema>;
