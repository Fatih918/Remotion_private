import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { marketingVideoSchema } from "../../schemas/marketing";
import { WhisperSubtitleProvider } from "../subtitles/WhisperSubtitleProvider";
import type { SubtitleCue } from "../subtitles/contracts";
import { EdgeTTSProvider } from "../voiceover/EdgeTTSProvider";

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
  --whisper-model <name>  Local Whisper model (default: base)
  --python <path>         Python executable (default: python; PYTHON env is respected)
  --help                  Show this help

Edge TTS requires an internet connection. Whisper runs locally and requires the openai-whisper Python package.
`;

const parseArguments = (args: string[]): CliOptions | null => {
  const values = new Map<string, string>();

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--help") {
      console.log(usage);
      return null;
    }

    if (![
      "--input",
      "--output-dir",
      "--props-output",
      "--voice",
      "--lang",
      "--whisper-model",
      "--python",
    ].includes(argument)) {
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
    outputDirectory: values.get("--output-dir") ?? "public/voiceover/marketing-video",
    propsOutput: values.get("--props-output") ?? "out/generated-marketing-video-props.json",
    voice: values.get("--voice") ?? "id-ID-ArdiNeural",
    lang: values.get("--lang") ?? "id-ID",
    whisperModel: values.get("--whisper-model") ?? "base",
    pythonExecutable: values.get("--python") ?? process.env.PYTHON ?? "python",
  };
};

const main = async () => {
  const options = parseArguments(process.argv.slice(2));
  if (!options) return;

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

  const edgeTts = new EdgeTTSProvider({ voice: options.voice, lang: options.lang });
  const whisper = new WhisperSubtitleProvider({
    pythonExecutable: options.pythonExecutable,
    model: options.whisperModel,
  });

  const voiceover: Record<keyof typeof narrationSegments, string> = {
    hook: "",
    problem: "",
    solution: "",
    benefits: "",
    callToAction: "",
  };
  const subtitles: Record<keyof typeof narrationSegments, SubtitleCue[]> = {
    hook: [],
    problem: [],
    solution: [],
    benefits: [],
    callToAction: [],
  };

  await mkdir(outputDirectory, { recursive: true });

  for (const [scene, text] of Object.entries(narrationSegments) as Array<
    [keyof typeof narrationSegments, string]
  >) {
    const outputPath = resolve(outputDirectory, `${scene}.mp3`);
    await edgeTts.synthesize({ text, outputPath });
    voiceover[scene] = relative(publicDirectory, outputPath).split(sep).join("/");
    console.log(`Generated ${scene} voice-over: ${outputPath}`);

  }

  const scenes = Object.keys(narrationSegments) as Array<keyof typeof narrationSegments>;
  const subtitleResults = await whisper.transcribeMany(
    scenes.map((scene) => resolve(outputDirectory, `${scene}.mp3`)),
  );
  scenes.forEach((scene, index) => {
    subtitles[scene] = subtitleResults[index];
    console.log(`Transcribed ${scene}: ${subtitles[scene].length} subtitle segments`);
  });

  const propsOutputPath = resolve(options.propsOutput);
  await mkdir(dirname(propsOutputPath), { recursive: true });
  await writeFile(
    propsOutputPath,
    `${JSON.stringify({ ...script, voiceover, subtitles }, null, 2)}\n`,
    "utf8",
  );

  console.log("Marketing voice-over and subtitle assets generated successfully.");
  console.log("Voice provider: Edge TTS");
  console.log(`Voice: ${options.voice} (${options.lang})`);
  console.log(`Subtitle provider: local OpenAI Whisper (${options.whisperModel})`);
  console.log(`Composition props: ${propsOutputPath}`);
};

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Unknown error";
  console.error(`Voice-over generation failed: ${message}`);
  process.exitCode = 1;
});
