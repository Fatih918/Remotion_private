import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { marketingVideoSchema } from "../../schemas/marketing";
import { EdgeTTSProvider } from "../voiceover/EdgeTTSProvider";
import { WhisperSubtitleProvider } from "../subtitles/WhisperSubtitleProvider";

type CliOptions = {
  input: string;
  outputDirectory: string;
  propsOutput: string;
  voice: string;
  lang: string;
  whisperModel: string;
  pythonExecutable: string;
};

const usage = `Usage:
  npm run generate:voiceover -- --input <script.json> [options]

Options:
  --input <path>          Generated marketing script JSON (required)
  --output-dir <path>     Audio output directory inside public/ (default: public/voiceover/marketing-video)
  --props-output <path>   Composition props output (default: out/generated-marketing-video-props.json)
  --voice <name>          Edge TTS voice (default: id-ID-ArdiNeural)
  --lang <locale>         Voice locale (default: id-ID)
  --help                  Show this help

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

    if (
      ![
        "--input",
        "--output-dir",
        "--props-output",
        "--voice",
        "--lang",
      ].includes(argument)
    ) {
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
    outputDirectory:
      values.get("--output-dir") ?? "public/voiceover/marketing-video",
    propsOutput:
      values.get("--props-output") ??
      "out/generated-marketing-video-props.json",
    voice: values.get("--voice") ?? "id-ID-ArdiNeural",
    lang: values.get("--lang") ?? "id-ID",
  };
};

const main = async () => {
  const options = parseArguments(process.argv.slice(2));

  if (!options) {
    return;
  }

  const inputPath = resolve(options.input);
  const outputDirectory = resolve(options.outputDirectory);
  const publicDirectory = resolve("public");
  const relativeOutputDirectory = relative(publicDirectory, outputDirectory);

  if (
    relativeOutputDirectory === ".." ||
    relativeOutputDirectory.startsWith(`..${sep}`) ||
    isAbsolute(relativeOutputDirectory)
  ) {
    throw new Error("Audio output directory must be inside the public/ directory.");
  }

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
  const narrationSegments = {
    hook: script.hook,
    problem: script.problem,
    solution: script.solution,
    benefits: script.benefits.join(". "),
    callToAction: script.callToAction,
  };

  const provider = new EdgeTTSProvider({
    voice: options.voice,
    lang: options.lang,
  });

  const voiceover: Record<keyof typeof narrationSegments, string> = {
    hook: "",
    problem: "",
    solution: "",
    benefits: "",
    callToAction: "",
  };

  await mkdir(outputDirectory, { recursive: true });

  for (const [scene, text] of Object.entries(narrationSegments) as Array<
    [keyof typeof narrationSegments, string]
  >) {
    const filename = `${scene}.mp3`;
    const outputPath = resolve(outputDirectory, filename);

    await provider.synthesize({
      text,
      outputPath,
    });

    voiceover[scene] = relative(
      publicDirectory,
      outputPath,
    ).split(sep).join("/");

    console.log(`Generated ${scene} voice-over: ${outputPath}`);
  }

  const propsOutputPath = resolve(options.propsOutput);
  await mkdir(dirname(propsOutputPath), { recursive: true });
  await writeFile(
    propsOutputPath,
    `${JSON.stringify({ ...script, voiceover }, null, 2)}\n`,
    "utf8",
  );

  console.log("Marketing voice-over assets generated successfully.");
  console.log("Provider: Edge TTS + local OpenAI Whisper");\n  console.log(`Whisper model: ${options.whisperModel}`);
  console.log(`Voice: ${options.voice} (${options.lang})`);
  console.log(`Composition props: ${propsOutputPath}`);
};

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Unknown error";
  console.error(`Voice-over generation failed: ${message}`);
  process.exitCode = 1;
});
