import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type { MarketingBriefInput } from "../../schemas/marketing-brief";
import { OllamaTextGenerationProvider } from "../ollama/OllamaTextGenerationProvider";
import { generateMarketingScript } from "../script/generateMarketingScript";

type CliOptions = {
  input: string;
  output: string;
  model: string;
  baseUrl: string;
};

const usage = `Usage:
  npm run generate:script -- --input <brief.json> [options]

Options:
  --input <path>       JSON file containing a marketing brief (required)
  --output <path>      Output JSON path (default: out/generated-marketing-script.json)
  --model <name>       Ollama model (default: qwen3:1.7b)
  --base-url <url>     Ollama base URL (default: http://127.0.0.1:11434)
  --help               Show this help
`;

const parseArguments = (args: string[]): CliOptions | null => {
  const values = new Map<string, string>();

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];

    if (argument === "--help") {
      console.log(usage);
      return null;
    }

    if (!["--input", "--output", "--model", "--base-url"].includes(argument)) {
      throw new Error(`Unknown option: ${argument}\n\n${usage}`);
    }

    const value = args[index + 1];

    if (!value || value.startsWith("--")) {
      throw new Error(`Missing value for ${argument}.\n\n${usage}`);
    }

    values.set(argument, value);
    index += 1;
  }

  const input = values.get("--input");

  if (!input) {
    throw new Error(`The --input option is required.\n\n${usage}`);
  }

  return {
    input,
    output: values.get("--output") ?? "out/generated-marketing-script.json",
    model: values.get("--model") ?? "qwen3:1.7b",
    baseUrl: values.get("--base-url") ?? "http://127.0.0.1:11434",
  };
};

const main = async () => {
  const options = parseArguments(process.argv.slice(2));

  if (!options) {
    return;
  }

  const inputPath = resolve(options.input);
  const outputPath = resolve(options.output);

  let rawBrief: string;

  try {
    rawBrief = await readFile(inputPath, "utf8");
  } catch {
    throw new Error(`Could not read input brief: ${inputPath}`);
  }

  let brief: unknown;

  try {
    brief = JSON.parse(rawBrief);
  } catch {
    throw new Error("The input brief is not valid JSON.");
  }

  const provider = new OllamaTextGenerationProvider({
    baseUrl: options.baseUrl,
    model: options.model,
  });

  const videoProps = await generateMarketingScript(
    brief as MarketingBriefInput,
    provider,
  );

  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, `${JSON.stringify(videoProps, null, 2)}\n`, "utf8");

  console.log("Marketing script generated successfully.");
  console.log(`Model: ${options.model}`);
  console.log(`Output: ${outputPath}`);
};

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Unknown error";
  console.error(`Script generation failed: ${message}`);
  process.exitCode = 1;
});
