# Remotion CLI Renderer and Batch Worker

## Start the worker

Install the project dependencies, make sure Ollama is running, and ensure the Python environment used by Whisper has `faster-whisper` installed. FFmpeg and FFprobe should be available on PATH (or configured with `FFMPEG_PATH` and `FFPROBE_PATH` for other asset/QC commands).

Create a template preset in `data/templates` before enqueueing jobs. The marketing handler currently accepts only a `MarketingVideo` preset at 720x1280, 30 FPS, MP4 (h264/h265), concurrency 1.

Run:

```powershell
npm run worker
```

The worker polls the SQLite queue and handles jobs with type `marketing-video`. It uses the existing Ollama, Edge TTS, Whisper, QC, and output manager implementations.

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `BATCH_QUEUE_DB` | `data/batch-jobs.sqlite` | SQLite job queue |
| `TEMPLATE_PRESET_DIR` | `data/templates` | JSON template preset directory |
| `PRODUCTION_OUTPUT_DIR` | `data/outputs` | Managed video outputs and manifests |
| `PUBLIC_DIR` | `public` | Remotion static assets and generated voice-over |
| `BATCH_WORKSPACE_DIR` | `out/batch-jobs` | Temporary job workspace |
| `BATCH_WORKER_ID` | generated | Worker identity |
| `BATCH_POLL_INTERVAL_MS` | `1000` | Queue polling interval |
| `BATCH_LEASE_MS` | `60000` | Job lease and heartbeat interval |
| `REMOTION_ENTRY_FILE` | `src/index.ts` | Remotion entry point |
| `OLLAMA_BASE_URL` | `http://127.0.0.1:11434` | Local Ollama endpoint |
| `OLLAMA_MODEL` | `qwen3:1.7b` | Text generation model |
| `EDGE_TTS_VOICE` | `id-ID-ArdiNeural` | Edge TTS voice |
| `EDGE_TTS_LANG` | `id-ID` | Edge TTS locale |
| `PYTHON` | `python` | Python executable for Whisper |
| `WHISPER_MODEL` | `base` | Whisper model |
| `WHISPER_SCRIPT` | `scripts/transcribe_audio.py` | Whisper batch transcription script |

## Renderer behavior

The renderer starts the installed Remotion CLI directly through Node.js, passes arguments as an array (no shell interpolation), and uses the preset codec with concurrency fixed at 1. It verifies the entry file and props JSON before starting. On cancellation it terminates the Remotion process tree (Windows: `taskkill /T`; POSIX: process-group signal).

The worker handles SIGINT/SIGTERM gracefully: it stops polling and lets an active handler finish before closing SQLite. The existing worker lease heartbeat remains active while a job is running.

## Queue payload

The queue job type must be `marketing-video`. Its payload is:

```json
{
  "brief": {
    "brandName": "Example",
    "productName": "Example Product",
    "productDescription": "A concise product description",
    "targetAudience": "Indonesian students",
    "keyFeatures": ["Feature one"],
    "tone": "friendly",
    "objective": "conversion"
  },
  "presetId": "marketing-vertical"
}
```

The brief must satisfy the repository's `marketingBriefSchema`.

## Current limitations

- This bootstrap only registers the `marketing-video` handler.
- It does not add a dashboard job-submission form or enqueue CLI.
- Edge TTS and Whisper calls cannot be interrupted mid-request; cancellation is observed between their calls. The Remotion render process itself is terminated on cancellation.
- A crash after output registration but before queue completion can still create a duplicate output on retry; idempotent output registration is a separate hardening task.
- CI tests the renderer process contract with a fake CLI. Actual Windows end-to-end validation with Ollama, Edge TTS, Whisper, FFmpeg/FFprobe, and Remotion is still required.
