# Marketing input contracts

- `marketingVideoSchema` validates the structured data consumed by the marketing composition.
- `marketingBatchSchema` validates a batch containing 1–30 videos.
- AI providers must return data matching these schemas; provider output is not rendered directly.

The first composition is a 45-second, 30 FPS, 9:16 template. Voice generation, subtitle timing,
asset selection, and batch rendering are separate implementation stages and are not included yet.
