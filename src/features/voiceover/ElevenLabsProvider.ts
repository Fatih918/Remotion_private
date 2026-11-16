import { mkdir, stat, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type {
  TextToSpeechProvider,
  TextToSpeechRequest,
} from "./contracts";

type ElevenLabsFetch = typeof fetch;

type ElevenLabsProviderOptions = {
  apiKey: string;
  voiceId: string;
  modelId?: string;
  fetchImplementation?: ElevenLabsFetch;
};

export class ElevenLabsProvider implements TextToSpeechProvider {
  private readonly apiKey: string;
  private readonly voiceId: string;
  private readonly modelId: string;
  private readonly fetchImplementation: ElevenLabsFetch;

  constructor(options: ElevenLabsProviderOptions) {
    if (!options.apiKey.trim()) {
      throw new Error("ELEVENLABS_API_KEY is required.");
    }

    if (!options.voiceId.trim()) {
      throw new Error("An ElevenLabs voice ID is required.");
    }

    this.apiKey = options.apiKey;
    this.voiceId = options.voiceId;
    this.modelId = options.modelId ?? "eleven_multilingual_v2";
    this.fetchImplementation = options.fetchImplementation ?? fetch;
  }

  async synthesize(request: TextToSpeechRequest): Promise<void> {
    const text = request.text.trim();

    if (!text) {
      throw new Error("Voice-over text must not be empty.");
    }

    if (!request.outputPath.trim()) {
      throw new Error("Voice-over output path must not be empty.");
    }

    const outputPath = resolve(request.outputPath);
    await mkdir(dirname(outputPath), { recursive: true });

    const response = await this.fetchImplementation(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(this.voiceId)}`,
      {
        method: "POST",
        headers: {
          "xi-api-key": this.apiKey,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text,
          model_id: this.modelId,
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
            style: 0.3,
          },
        }),
      },
    );

    if (!response.ok) {
      const details = await response.text();
      throw new Error(
        `ElevenLabs request failed (${response.status}): ${details || "No error details returned."}`,
      );
    }

    const audio = Buffer.from(await response.arrayBuffer());

    if (audio.length === 0) {
      throw new Error("ElevenLabs returned an empty audio response.");
    }

    await writeFile(outputPath, audio);

    const outputStats = await stat(outputPath);

    if (!outputStats.isFile() || outputStats.size === 0) {
      throw new Error(`Voice-over output is empty or invalid: ${outputPath}`);
    }
  }
}
