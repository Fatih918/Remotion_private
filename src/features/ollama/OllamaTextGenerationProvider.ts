import type { TextGenerationProvider } from "../script/contracts";

type OllamaFetchResponse = {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
};

type OllamaFetch = (
  input: string,
  init: {
    method: "POST";
    headers: Record<string, string>;
    body: string;
  },
) => Promise<OllamaFetchResponse>;

export type OllamaProviderOptions = {
  baseUrl?: string;
  model?: string;
  temperature?: number;
  fetch?: OllamaFetch;
};

type OllamaChatResponse = {
  message?: {
    content?: unknown;
  };
};

const defaultFetch = (): OllamaFetch => {
  const runtime = globalThis as unknown as { fetch?: OllamaFetch };

  if (!runtime.fetch) {
    throw new Error(
      "The current Node.js runtime does not provide fetch. Use Node.js 20.19 or newer.",
    );
  }

  return runtime.fetch.bind(globalThis);
};

export class OllamaTextGenerationProvider implements TextGenerationProvider {
  private readonly baseUrl: string;
  private readonly model: string;
  private readonly temperature: number;
  private readonly fetchImpl: OllamaFetch;

  constructor(options: OllamaProviderOptions = {}) {
    this.baseUrl = (options.baseUrl ?? "http://127.0.0.1:11434").replace(/\/+$/, "");
    this.model = options.model ?? "qwen3:1.7b";
    this.temperature = options.temperature ?? 0.4;
    this.fetchImpl = options.fetch ?? defaultFetch();

    if (!this.model.trim()) {
      throw new Error("An Ollama model name is required.");
    }

    if (
      !Number.isFinite(this.temperature) ||
      this.temperature < 0 ||
      this.temperature > 2
    ) {
      throw new Error("Ollama temperature must be between 0 and 2.");
    }
  }

  async generateText(prompt: string): Promise<string> {
    if (!prompt.trim()) {
      throw new Error("The generation prompt cannot be empty.");
    }

    let response: OllamaFetchResponse;

    try {
      response = await this.fetchImpl(`${this.baseUrl}/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: this.model,
          messages: [{ role: "user", content: prompt }],
          stream: false,
          format: "json",
          options: {
            temperature: this.temperature,
          },
        }),
      });
    } catch {
      throw new Error(
        "Could not connect to Ollama. Check that Ollama is running at the configured address.",
      );
    }

    if (!response.ok) {
      throw new Error(
        `Ollama request failed with HTTP ${response.status}. Check the model name and Ollama service.`,
      );
    }

    let payload: unknown;

    try {
      payload = await response.json();
    } catch {
      throw new Error("Ollama returned an unreadable API response.");
    }

    const content = (payload as OllamaChatResponse | null)?.message?.content;

    if (typeof content !== "string" || !content.trim()) {
      throw new Error("Ollama response did not contain message.content.");
    }

    return content.trim();
  }
}
