export type TextToSpeechRequest = {
  text: string;
  outputPath: string;
};

export interface TextToSpeechProvider {
  synthesize(request: TextToSpeechRequest): Promise<void>;
}
