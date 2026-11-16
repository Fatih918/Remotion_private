import { mkdir, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { EdgeTTS } from "node-edge-tts";
import type {
  TextToSpeechProvider,
  TextToSpeechRequest,
} from "./contracts";

type EdgeTTSClient = Pick<EdgeTTS, "ttsPromise">;
type EdgeTTSConfiguration = ConstructorParameters<typeof EdgeTTS>[0];
type EdgeTTSFactory = (configuration: EdgeTTSConfiguration) => EdgeTTSClient;

type EdgeTTSProviderOptions = {
  voice?: string;
  lang?: string;
  timeout?: number;
  ttsFactory?: EdgeTTSFactory;
};

export class EdgeTTSProvider implements TextToSpeechProvider {
  private readonly client: EdgeTTSClient;
  private readonly voice: string;

  constructor(options: EdgeTTSProviderOptions = {}) {
    this.voice = options.voice ?? "id-ID-ArdiNeural";
    const configuration: EdgeTTSConfiguration = {
      voice: this.voice,
      lang: options.lang ?? "id-ID",
      outputFormat: "audio-24khz-96kbitrate-mono-mp3",
      timeout: options.timeout ?? 60_000,
    };

    const createClient =
      options.ttsFactory ??
      ((config: EdgeTTSConfiguration) => new EdgeTTS(config));

    this.client = createClient(configuration);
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
    await this.client.ttsPromise(text, outputPath);

    const outputStats = await stat(outputPath);

    if (!outputStats.isFile() || outputStats.size === 0) {
      throw new Error(`Edge TTS output is empty or invalid: ${outputPath}`);
    }
  }
}
