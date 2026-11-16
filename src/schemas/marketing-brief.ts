import { z } from "zod";

export const marketingBriefSchema = z.object({
  brandName: z.string().trim().min(1).max(60),
  productName: z.string().trim().min(1).max(100),
  productDescription: z.string().trim().min(1).max(500),
  targetAudience: z.string().trim().min(1).max(240),
  keyFeatures: z.array(z.string().trim().min(1).max(120)).min(1).max(5),
  tone: z.enum(["professional", "friendly", "bold", "educational", "minimal"]),
  objective: z.enum(["awareness", "consideration", "conversion"]),
  language: z.string().trim().min(2).max(40).default("Indonesian"),
  callToAction: z.string().trim().min(1).max(120).optional(),
  price: z.string().trim().max(60).optional(),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#F97316"),
  backgroundColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#111827"),
  textColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#FFFFFF"),
});

export type MarketingBrief = z.infer<typeof marketingBriefSchema>;
export type MarketingBriefInput = z.input<typeof marketingBriefSchema>;
