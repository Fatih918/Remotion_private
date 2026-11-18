import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { marketingBriefSchema, type MarketingBriefInput } from "../../schemas/marketing-brief";
import { marketingVideoSchema } from "../../schemas/marketing";
import { generateMarketingScript } from "../script/generateMarketingScript";
import type { TextGenerationProvider } from "../script/contracts";
import type { TextToSpeechProvider } from "../voiceover/contracts";
import type { SubtitleCue } from "../subtitles/contracts";
import type { TemplatePreset } from "../templates/schema";
import { templatePresetSchema } from "../templates/schema";
import type { ProductionOutput } from "../outputs/contracts";
import type { VideoQualityReport } from "../qc/contracts";
import { runVideoQualityCheck } from "../qc/runVideoQualityCheck";
import type { BatchJobContext, BatchJobHandler } from "./BatchWorker";

const batchPayloadSchema = z.object({
  brief: marketingBriefSchema,
  presetId: templatePresetSchema.shape.id,
}).strict();

type BatchPayload = {
  brief: MarketingBriefInput;
  presetId: string;
};

type SubtitleProvider = {
  transcribeMany(audioPaths: string[]): Promise<SubtitleCue[][]>;
};

type PresetReader = {
  getById(id: string): Promise<TemplatePreset | null>;
};

type OutputWriter = {
  register(input: {
    jobId: string;
    presetId: string;
    compositionId: string;
    renderedFilePath: string;
    qcStatus: "passed" | "warning";
  }): Promise<ProductionOutput>;
  getByJobId?(jobId: string): Promise<ProductionOutput | null>;
  verify?(id: string): Promise<{ valid: boolean }>;
};

export type MarketingVideoRenderRequest = {
  compositionId: string;
  propsPath: string;
  outputPath: string;
  preset: TemplatePreset;
  signal: AbortSignal;
};

export type MarketingVideoBatchDependencies = {
  textProvider: TextGenerationProvider;
  voiceoverProvider: TextToSpeechProvider;
  subtitleProvider: SubtitleProvider;
  presets: PresetReader;
  outputManager: OutputWriter;
  renderVideo(request: MarketingVideoRenderRequest): Promise<void>;
  qualityCheck?: typeof runVideoQualityCheck;
  publicDirectory?: string;
  workspaceDirectory?: string;
};

const SCENES = ["hook", "problem", "solution", "benefits", "callToAction"] as const;
type Scene = (typeof SCENES)[number];

function assertNotAborted(context: BatchJobContext): void {
  context.throwIfCancelled();
  if (context.signal.aborted) throw new Error("Marketing video job was aborted.");
}

function outputExtension(): string {
  return ".mp4";
}

function qcStatus(report: VideoQualityReport): "passed" | "warning" {
  if (report.status === "failed") {
    const failures = report.checks.filter((check) => check.status === "failed");
    throw new Error(`Video quality check failed: ${failures.map((check) => check.id).join(", ")}`);
  }
  return report.status;
}

export function createMarketingVideoBatchHandler(
  dependencies: MarketingVideoBatchDependencies,
): BatchJobHandler {
  const publicDirectory = path.resolve(dependencies.publicDirectory ?? "public");
  const workspaceDirectory = path.resolve(dependencies.workspaceDirectory ?? "out/batch-jobs");
  const qualityCheck = dependencies.qualityCheck ?? runVideoQualityCheck;

  return async (context) => {
    const jobId = z.string().uuid().parse(context.job.id);
    const payload = batchPayloadSchema.parse(context.job.payload) as BatchPayload;
    const preset = await dependencies.presets.getById(payload.presetId);
    if (!preset) throw new Error(`Template preset "${payload.presetId}" does not exist.`);
    if (preset.compositionId !== "MarketingVideo") {
      throw new Error(`Unsupported composition "${preset.compositionId}". This handler supports MarketingVideo only.`);
    }
    if (preset.format.width !== 720 || preset.format.height !== 1280 || preset.format.fps !== 30) {
      throw new Error("MarketingVideo currently requires a 720x1280, 30 FPS preset.");
    }
    if (preset.render.codec !== "h264" && preset.render.codec !== "h265") {
      throw new Error("MarketingVideo QC currently supports MP4 codecs h264 and h265 only.");
    }
    if (preset.render.concurrency !== 1) {
      throw new Error("Marketing video batch rendering is restricted to concurrency 1 on the current production profile.");
    }

    // Recover a committed output if the previous attempt crashed before queue completion.
    assertNotAborted(context);
    const committedOutput = await dependencies.outputManager.getByJobId?.(jobId);
    if (committedOutput) {
      if (committedOutput.presetId !== preset.id || committedOutput.compositionId !== preset.compositionId) {
        throw new Error("Existing output metadata does not match the retried job.");
      }
      if (!dependencies.outputManager.verify) {
        throw new Error("Output verification is required before recovering a committed job.");
      }
      const verification = await dependencies.outputManager.verify(committedOutput.id);
      if (!verification.valid) {
        throw new Error("Existing production output failed checksum verification; manual reconciliation is required.");
      }
      context.log("info", "Recovered previously registered output: " + committedOutput.id + ".");
      context.reportProgress(100, "Recovered completed production output.");
      return committedOutput;
    }

    const jobWorkspace = path.join(workspaceDirectory, jobId);
    const audioDirectory = path.join(publicDirectory, "voiceover", "batch", jobId);
    const propsPath = path.join(jobWorkspace, "composition-props.json");
    const outputPath = path.join(jobWorkspace, `rendered${outputExtension()}`);
    await Promise.all([
      rm(jobWorkspace, { recursive: true, force: true }),
      rm(audioDirectory, { recursive: true, force: true }),
    ]);
    await Promise.all([
      mkdir(jobWorkspace, { recursive: true }),
      mkdir(audioDirectory, { recursive: true }),
    ]);

    assertNotAborted(context);
    context.reportProgress(5, "Generating validated marketing script.");
    const script = await generateMarketingScript(payload.brief, dependencies.textProvider);
    assertNotAborted(context);

    const narration: Record<Scene, string> = {
      hook: script.hook,
      problem: script.problem,
      solution: script.solution,
      benefits: script.benefits.join(". "),
      callToAction: script.callToAction,
    };
    const voiceover = {} as Record<Scene, string>;
    const audioPaths: string[] = [];

    for (const scene of SCENES) {
      assertNotAborted(context);
      const audioPath = path.join(audioDirectory, `${scene}.mp3`);
      await dependencies.voiceoverProvider.synthesize({
        text: narration[scene],
        outputPath: audioPath,
      });
      voiceover[scene] = path.relative(publicDirectory, audioPath).split(path.sep).join("/");
      audioPaths.push(audioPath);
      context.log("info", `Generated Edge TTS audio for scene "${scene}".`);
    }

    assertNotAborted(context);
    context.reportProgress(35, "Transcribing voice-over with Whisper.");
    const subtitleResults = await dependencies.subtitleProvider.transcribeMany(audioPaths);
    if (subtitleResults.length !== SCENES.length) {
      throw new Error("Subtitle provider returned an unexpected number of scene results.");
    }
    const subtitles = Object.fromEntries(
      SCENES.map((scene, index) => [scene, subtitleResults[index]]),
    ) as Record<Scene, SubtitleCue[]>;

    const compositionProps = marketingVideoSchema.parse({
      ...script,
      voiceover,
      subtitles,
    });
    await writeFile(propsPath, `${JSON.stringify(compositionProps, null, 2)}\n`, "utf8");

    assertNotAborted(context);
    context.reportProgress(50, "Rendering MarketingVideo composition.");
    await dependencies.renderVideo({
      compositionId: preset.compositionId,
      propsPath,
      outputPath,
      preset,
      signal: context.signal,
    });

    assertNotAborted(context);
    context.reportProgress(85, "Running production quality checks.");
    const report = await qualityCheck({
      videoPath: outputPath,
      propsPath,
      expectedWidth: preset.format.width,
      expectedHeight: preset.format.height,
      expectedFps: preset.format.fps,
    });
    const status = qcStatus(report);

    assertNotAborted(context);
    context.reportProgress(95, "Registering verified production output.");
    const output = await dependencies.outputManager.register({
      jobId,
      presetId: preset.id,
      compositionId: preset.compositionId,
      renderedFilePath: outputPath,
      qcStatus: status,
    });
    context.log("info", `Production output registered: ${output.id} (QC: ${status}).`);
    context.reportProgress(100, "Marketing video production completed.");
    return output;
  };
}
