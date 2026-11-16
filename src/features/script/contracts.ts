import { z } from "zod";

export const marketingScriptContentSchema = z.object({
  hook: z.string().trim().min(1).max(180),
  problem: z.string().trim().min(1).max(240),
  solution: z.string().trim().min(1).max(240),
  benefits: z.array(z.string().trim().min(1).max(120)).min(1).max(3),
  callToAction: z.string().trim().min(1).max(120),
});

export type MarketingScriptContent = z.infer<
  typeof marketingScriptContentSchema
>;

export interface TextGenerationProvider {
  generateText(prompt: string): Promise<string>;
}
