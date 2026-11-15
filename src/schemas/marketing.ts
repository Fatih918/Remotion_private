import { z } from "zod";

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
});

export type MarketingVideoProps = z.infer<typeof marketingVideoSchema>;
