import { z } from "zod";
import { marketingVideoSchema } from "./marketing";

export const marketingBatchSchema = z.object({
  batchId: z.string().min(1).max(80),
  videos: z
    .array(
      z.object({
        id: z.string().min(1).max(80),
        props: marketingVideoSchema,
      }),
    )
    .min(1)
    .max(30),
});

export type MarketingBatch = z.infer<typeof marketingBatchSchema>;
