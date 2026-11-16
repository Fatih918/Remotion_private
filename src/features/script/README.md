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

## Provider integration

Implement `TextGenerationProvider.generateText(prompt)` in a provider adapter and inject it into
`generateMarketingScript`. API keys and provider-specific SDKs must remain outside this feature.
No AI provider is bundled in this change.

The provider must return raw JSON matching `marketingScriptContentSchema`. Invalid JSON or
schema-invalid content is rejected before it reaches Remotion.

## Current limitations

- One brief produces one script; batch orchestration is a separate feature.
- No retries, model selection, persistence, or provider implementation yet.
- The engine validates structure and limits unsupported claims in its prompt, but cannot guarantee
  factual accuracy of generated copy. Product claims still require human review.
