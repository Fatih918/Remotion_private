import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { marketingVideoSchema } from "../../schemas/marketing";
import { EdgeTTSProvider } from "../voiceover/EdgeTTSProvider";

type CliOptions = {
  input: string;
  output: string;
  voice: string;
  lang: string;
};

const usage = `Usage:
  npm run generate:voiceover -- --input <script.json> [options]

Options:
  --input <path>       Generated marketing script JSON (required)
  --output <path>      MP3 output path (default: public/voiceover/marketing-voiceover.mp3)
  --voice <name>       Edge TTS voice (default: id-ID-ArdiNeural)
  --lang <locale>      Voice locale (default: id-ID)
  --help               Show this help

No API key is required. Edge TTS uses Microsoft's online speech service, so an internet connection is required.
`;

const parseArguments = (args: string[]): CliOptions | null => {
  const values = new Map<string, string>();

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];

    if (argument === "--help") {
      console.log(usage);
      return null;
    }

    if (!["--input", "--output", "--voice", "--lang"].includes(argument)) {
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
    throw new Error(`--input is required.\n\n${usage}`);
  }

  return {
    input,
    output:
      values.get("--output") ??
      "public/voiceover/marketing-voiceover.mp3",
    voice: values.get("--voice") ?? "id-ID-ArdiNeural",
    lang: values.get("--lang") ?? "id-ID",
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
  const provider = new EdgeTTSProvider({
    voice: options.voice,
    lang: options.lang,
  });

  await provider.synthesize({
    text: buildNarration(script),
    outputPath,
  });

  console.log("Marketing voice-over generated successfully.");
  console.log("Provider: Edge TTS");
  console.log(`Voice: ${options.voice} (${options.lang})`);
  console.log(`Output: ${outputPath}`);
};

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Unknown error";
  console.error(`Voice-over generation failed: ${message}`);
  process.exitCode = 1;
});
