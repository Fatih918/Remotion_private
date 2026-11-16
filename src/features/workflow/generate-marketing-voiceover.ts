import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { marketingVideoSchema } from "../../schemas/marketing";
import { ElevenLabsProvider } from "../voiceover/ElevenLabsProvider";

type CliOptions = {
  input: string;
  output: string;
  voiceId: string;
  modelId: string;
};

const usage = `Usage:
  npm run generate:voiceover -- --input <script.json> --voice-id <voice-id> [options]

Options:
  --input <path>       Generated marketing script JSON (required)
  --output <path>      MP3 output path (default: public/voiceover/marketing-voiceover.mp3)
  --voice-id <id>      ElevenLabs voice ID (required)
  --model <name>       ElevenLabs model (default: eleven_multilingual_v2)
  --help               Show this help

Environment:
  ELEVENLABS_API_KEY   Required API key; keep it out of source control
`;

const parseArguments = (args: string[]): CliOptions | null => {
  const values = new Map<string, string>();

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];

    if (argument === "--help") {
      console.log(usage);
      return null;
    }

    if (!["--input", "--output", "--voice-id", "--model"].includes(argument)) {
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
  const voiceId = values.get("--voice-id");

  if (!input || !voiceId) {
    throw new Error(`Both --input and --voice-id are required.\n\n${usage}`);
  }

  return {
    input,
    output:
      values.get("--output") ??
      "public/voiceover/marketing-voiceover.mp3",
    voiceId,
    modelId: values.get("--model") ?? "eleven_multilingual_v2",
  };
};

const buildNarration = (
  script: ReturnType<typeof marketingVideoSchema.parse>,
): string =>
  [
    script.hook,
    script.problem,
    script.solution,
    ...script.benefits,
    script.callToAction,
  ].join("\n\n");

const main = async () => {
  const options = parseArguments(process.argv.slice(2));

  if (!options) {
    return;
  }

  const apiKey = process.env.ELEVENLABS_API_KEY;

  if (!apiKey) {
    throw new Error(
      "ELEVENLABS_API_KEY is not set. Configure it in your local environment.",
    );
  }

  const inputPath = resolve(options.input);
  const outputPath = resolve(options.output);

  let rawScript: string;

  try {
    rawScript = await readFile(inputPath, "utf8");
  } catch {
    throw new Error(`Could not read generated script: ${inputPath}`);
  }

  let parsedScript: unknown;

  try {
    parsedScript = JSON.parse(rawScript);
  } catch {
    throw new Error("The generated script is not valid JSON.");
  }

  const script = marketingVideoSchema.parse(parsedScript);
  const provider = new ElevenLabsProvider({
    apiKey,
    voiceId: options.voiceId,
    modelId: options.modelId,
  });

  await provider.synthesize({
    text: buildNarration(script),
    outputPath,
  });

  console.log("Marketing voice-over generated successfully.");
  console.log(`Model: ${options.modelId}`);
  console.log(`Output: ${outputPath}`);
};

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Unknown error";
  console.error(`Voice-over generation failed: ${message}`);
  process.exitCode = 1;
});
