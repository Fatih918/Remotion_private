import { marketingVideoSchema } from "../../schemas/marketing";
import {
  marketingBriefSchema,
  type MarketingBriefInput,
} from "../../schemas/marketing-brief";
import {
  marketingScriptContentSchema,
  type TextGenerationProvider,
} from "./contracts";
import { buildMarketingPrompt } from "./buildMarketingPrompt";

export const generateMarketingScript = async (
  input: MarketingBriefInput,
  provider: TextGenerationProvider,
) => {
  const brief = marketingBriefSchema.parse(input);
  const rawResponse = await provider.generateText(buildMarketingPrompt(brief));

  let parsedResponse: unknown;

  try {
    parsedResponse = JSON.parse(rawResponse);
  } catch {
    throw new Error("The text provider returned invalid JSON.");
  }

  const script = marketingScriptContentSchema.parse(parsedResponse);

  return marketingVideoSchema.parse({
    brandName: brief.brandName,
    productName: brief.productName,
    ...script,
    price: brief.price,
    accentColor: brief.accentColor,
    backgroundColor: brief.backgroundColor,
    textColor: brief.textColor,
  });
};
