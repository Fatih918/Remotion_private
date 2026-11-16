# Script-to-video workflow

This workflow generates marketing video props before Remotion rendering.

## Why generation is separate from rendering

Ollama is a local external service. Calling it from a Remotion composition would make rendering
depend on model availability, network/service state, and generation latency. Instead, this CLI
generates and validates a JSON file first. Remotion then renders from that stable JSON input.

## 1. Prepare the brief

Create a JSON file, for example `examples/marketing-brief.example.json`. The file must match
`marketingBriefSchema`.

## 2. Start Ollama

Ensure the Ollama desktop/service is running and the selected model is downloaded:

```powershell
ollama list
```

The default model is `qwen3:1.7b`. Override it with `--model` if needed.

## 3. Generate the script data

```powershell
npm run generate:script -- --input examples/marketing-brief.example.json
```

Optional output/model settings:

```powershell
npm run generate:script -- --input examples/marketing-brief.example.json --output out/my-video-props.json --model qwen3:1.7b
```

The CLI writes validated `MarketingVideoProps` JSON. If the input, provider response, or final
schema is invalid, it exits with a non-zero status and does not write a success output.

## 4. Render

After generation, pass the JSON file as Remotion input props:

```powershell
npx remotion render src/index.ts MarketingVideo out/marketing-video.mp4 --props=out/generated-marketing-script.json --codec=h264 --concurrency=1
```

The `--props` flag accepts a path to a JSON file. The CLI keeps generation and rendering as
separate commands so a generated script can be reviewed or edited before rendering. Automated
render orchestration and batch support are separate follow-up work.

## Notes

- Generation is local and does not require an API key.
- Keep Ollama running during generation only. It is not required for rendering an already
  generated JSON file.
- The generated copy still needs human review for factual accuracy and suitability.
