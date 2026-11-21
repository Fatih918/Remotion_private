export type TextToSpeechRequest = {
  text: string;
  outputPath: string;
  signal?: AbortSignal;
};

export interface TextToSpeechProvider {
  readonly fileExtension?: ".mp3" | ".wav";
  synthesize(request: TextToSpeechRequest): Promise<void>;
}

export type TTSProviderId = "edge" | "coqui" | "pocket";

