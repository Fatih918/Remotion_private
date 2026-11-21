import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { copyFile, lstat, mkdir, realpath, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { AssetRecord } from "../assets/contracts";
import type { AssetCatalogReader } from "../assets/selectAssets";
import { selectAssets } from "../assets/selectAssets";
import { z } from "zod";
import { marketingBriefSchema, type MarketingBriefInput } from "../../schemas/marketing-brief";
import { marketingVideoSchema } from "../../schemas/marketing";
import { generateMarketingScript } from "../script/generateMarketingScript";
import type { TextGenerationProvider } from "../script/contracts";
import type { TextToSpeechProvider, TTSProviderId } from "../voiceover/contracts";
import type { SubtitleCue } from "../subtitles/contracts";
import type { TemplatePreset } from "../templates/schema";
import { templatePresetSchema } from "../templates/schema";
import type { ProductionOutput } from "../outputs/contracts";
import type { VideoQualityReport } from "../qc/contracts";
import { runVideoQualityCheck } from "../qc/runVideoQualityCheck";
import type { BatchJobContext, BatchJobHandler } from "./BatchWorker";

const assetRequirementSchema = z.object({
  kind: z.enum(["image", "video"]),
  category: z.string().min(1).max(64),
  requiredTags: z.array(z.string().min(1).max(40)).max(20).default([]),
  orientation: z.enum(["landscape", "portrait", "square", "any"]).default("portrait"),
  licensePolicy: z.enum(["verified-only", "allow-unknown"]).default("verified-only"),
}).strict();

const assetRequirementsSchema = z.object({
  hook: assetRequirementSchema.optional(),
  problem: assetRequirementSchema.optional(),
  solution: assetRequirementSchema.optional(),
  benefits: assetRequirementSchema.optional(),
  callToAction: assetRequirementSchema.optional(),
}).strict();

const batchPayloadSchema = z.object({
  brief: marketingBriefSchema,
  presetId: templatePresetSchema.shape.id,
  assetRequirements: assetRequirementsSchema.optional(),
  ttsProvider: z.enum(["edge", "coqui", "pocket"]).default("edge"),
}).strict();

type BatchPayload = {
  brief: MarketingBriefInput;
  presetId: string;
  assetRequirements?: z.infer<typeof assetRequirementsSchema>;
  ttsProvider: TTSProviderId;
};

type SubtitleProvider = {
  transcribeMany(audioPaths: string[], signal?: AbortSignal): Promise<SubtitleCue[][]>;
};

type PresetReader = {
  getById(id: string): Promise<TemplatePreset | null>;
};

type AssetCatalog = AssetCatalogReader & { getById(id: string): Promise<AssetRecord | null> };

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
  voiceoverProviders?: Partial<Record<TTSProviderId, TextToSpeechProvider>>;
  assertTTSProviderReady?(providerId: TTSProviderId): void;
  subtitleProvider: SubtitleProvider;
  presets: PresetReader;
  outputManager: OutputWriter;
  assetCatalog?: AssetCatalog;
  assetRoot?: string;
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

async function sha256File(filePath: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(filePath)) hash.update(chunk as Buffer);
  return hash.digest("hex");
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

    dependencies.assertTTSProviderReady?.(payload.ttsProvider);

    const jobWorkspace = path.join(workspaceDirectory, jobId);
    const audioDirectory = path.join(publicDirectory, "voiceover", "batch", jobId);
    const visualDirectory = path.join(publicDirectory, "managed-assets", jobId);
    const propsPath = path.join(jobWorkspace, "composition-props.json");
    const outputPath = path.join(jobWorkspace, `rendered${outputExtension()}`);
    await Promise.all([
      rm(jobWorkspace, { recursive: true, force: true }),
      rm(audioDirectory, { recursive: true, force: true }),
      rm(visualDirectory, { recursive: true, force: true }),
    ]);
    await Promise.all([
      mkdir(jobWorkspace, { recursive: true }),
      mkdir(audioDirectory, { recursive: true }),
    ]);

    const visuals: Record<string, { src: string; kind: "image" | "video"; assetId: string }> = {};
    if (payload.assetRequirements && Object.keys(payload.assetRequirements).length > 0) {
      if (!dependencies.assetCatalog || !dependencies.assetRoot) {
        throw new Error("Asset requirements were supplied, but the asset catalog or ASSET_ROOT is not configured.");
      }
      const assetRoot = await realpath(path.resolve(dependencies.assetRoot));
      await mkdir(visualDirectory, { recursive: true });
      const usedAssetIds = new Set<string>();
      for (const scene of SCENES) {
        const requirement = payload.assetRequirements[scene];
        if (!requirement) continue;
        assertNotAborted(context);
        const selection = await selectAssets(dependencies.assetCatalog, {
          kind: requirement.kind,
          category: requirement.category,
          requiredTags: requirement.requiredTags,
          orientation: requirement.orientation,
          licensePolicy: requirement.licensePolicy,
          limit: 100,
        });
        const selected = selection.alternatives.find((candidate) => !usedAssetIds.has(candidate.asset.id))?.asset;
        if (!selected) {
          throw new Error(`No eligible ${requirement.kind} asset matched scene "${scene}" (category: ${requirement.category}).`);
        }
        usedAssetIds.add(selected.id);
        const sourcePath = path.resolve(assetRoot, ...selected.storagePath.split("/"));
        const lexicalSource = path.relative(assetRoot, sourcePath);
        if (!lexicalSource || lexicalSource.startsWith("..") || path.isAbsolute(lexicalSource)) {
          throw new Error(`Selected asset "${selected.id}" has a storage path outside ASSET_ROOT.`);
        }
        const sourceInfo = await lstat(sourcePath);
        if (!sourceInfo.isFile() || sourceInfo.isSymbolicLink() || sourceInfo.size !== selected.fileSizeBytes) {
          throw new Error(`Selected asset "${selected.id}" is missing, unsafe, or has changed size.`);
        }
        const canonicalSource = await realpath(sourcePath);
        const relativeSource = path.relative(assetRoot, canonicalSource);
        if (!relativeSource || relativeSource.startsWith("..") || path.isAbsolute(relativeSource)) {
          throw new Error(`Selected asset "${selected.id}" resolves outside ASSET_ROOT.`);
        }
        if (await sha256File(canonicalSource) !== selected.checksumSha256) {
          throw new Error(`Selected asset "${selected.id}" failed SHA-256 verification.`);
        }
        const extension = path.extname(selected.fileName).toLowerCase();
        const allowedExtensions = requirement.kind === "image"
          ? [".jpg", ".jpeg", ".png", ".webp", ".gif"]
          : [".mp4", ".mov", ".webm", ".mkv"];
        if (!allowedExtensions.includes(extension)) {
          throw new Error(`Selected asset "${selected.id}" has an unsupported file extension.`);
        }
        const destinationName = `${scene}-${selected.id}${extension}`;
        const destination = path.join(visualDirectory, destinationName);
        await copyFile(canonicalSource, destination);
        const copiedInfo = await lstat(destination);
        if (copiedInfo.size !== selected.fileSizeBytes || await sha256File(destination) !== selected.checksumSha256) {
          throw new Error(`Selected asset "${selected.id}" changed while being staged for rendering.`);
        }
        visuals[scene] = {
          src: path.relative(publicDirectory, destination).split(path.sep).join("/"),
          kind: requirement.kind,
          assetId: selected.id,
        };
        context.log("info", `Selected verified ${requirement.kind} asset ${selected.id} for scene "${scene}".`);
      }
    }

    assertNotAborted(context);
    const selectedTTSProvider = payload.ttsProvider === "edge"
      ? dependencies.voiceoverProviders?.edge ?? dependencies.voiceoverProvider
      : dependencies.voiceoverProviders?.[payload.ttsProvider];
    if (!selectedTTSProvider) {
      throw new Error(`TTS provider "${payload.ttsProvider}" is not configured on this worker.`);
    }
    const audioExtension = selectedTTSProvider.fileExtension ?? ".mp3";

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
      const audioPath = path.join(audioDirectory, `${scene}${audioExtension}`);
      await selectedTTSProvider.synthesize({
        text: narration[scene],
        outputPath: audioPath,
        signal: context.signal,
      });
      voiceover[scene] = path.relative(publicDirectory, audioPath).split(path.sep).join("/");
      audioPaths.push(audioPath);
      context.log("info", `Generated ${payload.ttsProvider} TTS audio for scene "${scene}".`);
    }

    assertNotAborted(context);
    context.reportProgress(35, "Transcribing voice-over with Whisper.");
    const subtitleResults = await dependencies.subtitleProvider.transcribeMany(audioPaths, context.signal);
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
      ...(Object.keys(visuals).length > 0 ? { visuals } : {}),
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
      expectedVideoCodec: preset.render.codec === "h265" ? "hevc" : "h264",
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
