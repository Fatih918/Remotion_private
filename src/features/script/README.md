# Marketing script generation

This feature converts a validated marketing brief into the structured props consumed by the
`MarketingVideo` composition.

## Flow

1. Validate the incoming brief with `marketingBriefSchema`.
2. Build a provider-independent prompt with `buildMarketingPrompt`.
3. Ask an injected `TextGenerationProvider` for a JSON response.
4. Parse and validate the generated copy with `marketingScriptContentSchema`.
5. Combine the copy with trusted brief fields and validate the final result with
   `marketingVideoSchema`.

## Ollama provider

`OllamaTextGenerationProvider` implements the existing `TextGenerationProvider` contract and
uses Ollama's local `POST /api/chat` endpoint. It requests a non-streaming JSON response and
returns only `message.content` to the script engine.

Example:

```ts
import { generateMarketingScript } from "./generateMarketingScript";
import { OllamaTextGenerationProvider } from "../ollama/OllamaTextGenerationProvider";

const provider = new OllamaTextGenerationProvider({
  baseUrl: "http://127.0.0.1:11434",
  model: "qwen3:1.7b",
});

const videoData = await generateMarketingScript(brief, provider);
```

Defaults are `http://127.0.0.1:11434`, `qwen3:1.7b`, and temperature `0.4`.
Override these values when constructing the provider. The model must already be downloaded in
Ollama. No API key or paid service is required.

The provider accepts an optional fetch implementation, allowing deterministic tests without a
running Ollama service. The default implementation uses the Node.js built-in `fetch`.

## Provider boundary

The provider implementation stays outside the script feature. API transport details, local model
selection, and Ollama errors do not leak into `generateMarketingScript`.

## Current limitations

- One brief produces one script; batch orchestration is a separate feature.
- No automatic retries, cancellation, model installation, or persistence.
- Local generation speed depends on the model and available system resources.
- The engine validates structure and limits unsupported claims in its prompt, but cannot guarantee
  factual accuracy of generated copy. Product claims still require human review.
