# Marketing video batch handler

`createMarketingVideoBatchHandler()` adapts the existing local production components to the batch worker job contract.

## Job payload

Enqueue a job with this shape:

```json
{
  "brief": {
    "brandName": "Example Brand",
    "productName": "Example Product",
    "productDescription": "A short product description.",
    "targetAudience": "Beginner creators",
    "keyFeatures": ["Simple", "Practical"],
    "tone": "educational",
    "objective": "awareness"
  },
  "presetId": "vertical-marketing"
}
```

The preset must target `MarketingVideo`, use 720x1280 at 30 FPS, and keep render concurrency at 1. These constraints match the current Remotion composition and local hardware profile.

## Pipeline

1. Validate the job payload and load the template preset.
2. Generate the script with the injected text-generation provider (Ollama can be supplied).
3. Generate five scene voice-over files with the injected TTS provider (Edge TTS can be supplied).
4. Transcribe those files with the injected subtitle provider (local Whisper can be supplied).
5. Validate and persist the Remotion composition props.
6. Call the injected renderer with the composition, props path, output path, preset, and worker AbortSignal.
7. Run video QC and reject failed reports.
8. Register the output and its QC status with ProductionOutputManager.

The handler passes the worker AbortSignal to each TTS synthesis call, Whisper transcription, and the renderer. Local Python TTS uses Node child-process cancellation to terminate the running Python process; Whisper uses the AbortSignal-aware execFile API to stop its Python process. Edge TTS checks cancellation before and after synthesis, but node-edge-tts does not expose an AbortSignal-aware request API, so an in-flight online synthesis cannot be guaranteed to stop immediately. The handler checks cancellation between scenes and stages, preventing later work from starting after cancellation.

## Deliberate boundaries

The renderer is injected rather than invoking a shell command inside the feature. A production bootstrap must provide a Windows-compatible Remotion CLI runner that forwards cancellation and reports process failures. Tests use a deterministic fake renderer; they do not prove that the local Remotion/FFmpeg/Whisper/Ollama toolchain works together.

The current MarketingVideo composition does not consume Asset Manager selections. The handler therefore does not select decorative footage or images that the composition would ignore. Asset-driven scene composition is a separate integration requirement.

## Not yet mass-production ready

This adapter connects the existing generation, QC, and output components, but a complete production deployment still needs a concrete worker bootstrap and renderer, durable job submission from the dashboard, end-to-end Windows validation, crash/restart testing, output retention and backup policy, resource monitoring, and repeated batch soak tests. Edge TTS also depends on Microsoft's online service availability.
