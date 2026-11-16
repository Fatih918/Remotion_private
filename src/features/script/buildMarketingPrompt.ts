import type { MarketingBrief } from "../../schemas/marketing-brief";

export const buildMarketingPrompt = (brief: MarketingBrief): string => {
  const outputContract = {
    hook: "string, maximum 180 characters",
    problem: "string, maximum 240 characters",
    solution: "string, maximum 240 characters",
    benefits: "array of 1 to 3 concise strings, each maximum 120 characters",
    callToAction: "string, maximum 120 characters",
  };

  return [
    "You are a marketing copywriter creating a short vertical video script.",
    "Return only one valid JSON object. Do not use Markdown fences or add commentary.",
    "Write every script field in the requested language.",
    "Do not invent prices, statistics, testimonials, certifications, guarantees, or product capabilities.",
    "Use only facts explicitly present in the brief. If details are missing, keep the wording general.",
    "Make the hook concise, the problem relatable, the solution specific to the brief, and the CTA actionable.",
    "",
    "BRIEF:",
    JSON.stringify(brief, null, 2),
    "",
    "REQUIRED JSON SHAPE:",
    JSON.stringify(outputContract, null, 2),
  ].join("\n");
};
