# Local Production Dashboard

The dashboard is a lightweight local web interface for inspecting the SQLite batch queue and filesystem asset catalog. It does not add a hosted service or expose the local project to the LAN.

## Start

From the repository root:

```powershell
npm run dashboard
```

Open:

```text
http://127.0.0.1:4173
```

The server binds to `127.0.0.1` only. Do not change this to `0.0.0.0` without adding authentication and a deliberate network security design.

## Local paths

Defaults are relative to the repository root:

- Queue database: `data/batch-jobs.sqlite`
- Asset catalog: `data/assets/catalog`
- Dashboard port: `4173`

Optional environment variables:

- `BATCH_QUEUE_DB`: override the SQLite database path
- `ASSET_CATALOG_DIR`: override the asset catalog directory
- `DASHBOARD_PORT`: override the local HTTP port

## Current capabilities

- Queue overview counts for every job state
- Filter and inspect queued, processing, completed, failed, and cancelled jobs
- View persisted job logs and error information
- Request cancellation for queued or active jobs (active cancellation remains cooperative)
- Search the asset catalog by filename, category, and tags, and filter by media kind

The UI refreshes automatically every 10 seconds. It is intentionally read-only for asset metadata; it does not import, move, delete, or modify source media.

## Current limitations

- No authentication is configured. Keep the dashboard bound to loopback; do not expose it to a LAN or public network.
- Bulk submissions create a parent batch record and link every child job to its batch ID. The batch report aggregates status counts and average progress; individual jobs remain independently retryable.
- The queue uses Node's built-in `node:sqlite`; verify the actual Windows runtime before unattended production use.


## Manual retry of failed jobs

A failed job can be manually requeued from its job detail panel in the dashboard. Manual retry resets the attempt counter and progress, clears the previous terminal error state, and retains the original job payload and preset selection. The job then follows the normal worker pipeline, including QC and idempotent output recovery. Only jobs in the `failed` state can be manually retried; completed, cancelled, queued, and processing jobs cannot use this action.


## Bulk marketing-video submission

The **Bulk create videos** panel accepts a JSON array containing 1–50 marketing brief objects. Each brief uses the template preset and TTS engine selected in the single-job form above it.

Example:

```json
[
  {
    "brandName": "Brand A",
    "productName": "Product A",
    "productDescription": "A concise product description.",
    "targetAudience": "Indonesian students",
    "keyFeatures": ["Feature one", "Feature two"],
    "tone": "professional",
    "objective": "awareness",
    "language": "Indonesian"
  },
  {
    "brandName": "Brand B",
    "productName": "Product B",
    "productDescription": "Another concise product description.",
    "targetAudience": "Small business owners",
    "keyFeatures": ["Feature one"],
    "tone": "friendly",
    "objective": "conversion",
    "language": "Indonesian"
  }
]
```

The dashboard validates the complete array and every selected preset before enqueueing. The queue inserts all jobs in one SQLite transaction, so a validation or insert failure does not leave a partially-created set. The endpoint accepts at most 50 jobs and a 512 KB request body. Each job is still processed independently by the worker; worker concurrency remains controlled by the queue configuration.


## Batch tracking

Every bulk request creates a batch group and its child jobs in one SQLite transaction. The API returns the batch ID alongside the created jobs.

- `GET /api/batches?limit=50`: recent batch summaries
- `GET /api/batches/:batchId`: aggregate summary and all child jobs
- Aggregate states: queued, processing, completed, failed, cancelled, or mixed
- Summary progress is the rounded average progress across child jobs.
- Manual retry preserves the child's original batch association. A batch is an immutable grouping; retrying a failed child updates the aggregate state naturally.
- Jobs submitted individually remain ungrouped (`batchId: null`).

The batch record and all child jobs are inserted atomically. A failed insert rolls back the complete group, preventing orphan batch records or ungrouped children.


## System health and worker telemetry

The **System health** panel reads `GET /api/system/status` and displays:

- Worker heartbeat state: running, stopping, stopped, stale, not-running, or unavailable.
- Worker ID, process ID, last heartbeat age, and process RSS/heap memory.
- Current system free and total RAM.
- Jobs currently in the processing state, including worker ID and lease expiry.
- Available and total filesystem capacity for the workspace, output directory, voice-over directory, asset library, and queue database.

The worker writes an atomic status snapshot to `data/worker-status.json` every five seconds. The dashboard considers a non-stopped heartbeat older than 20 seconds stale. A missing heartbeat means the worker has not published a status file; it does not prove why the worker is absent.

Environment variable:

- `BATCH_WORKER_STATUS_FILE`: shared worker heartbeat file path. Both worker and dashboard must use the same value. Defaults to `data/worker-status.json`.

The dashboard computes filesystem capacity live using the nearest existing parent directory when a configured directory has not been created yet. Storage metrics are informational; disk admission is still enforced by the worker's `BATCH_MIN_FREE_DISK_MB` guard before it claims a job.

The dashboard remains local-only and does not send telemetry to an external service. A heartbeat is a liveness signal, not a full process supervisor: it cannot diagnose a stalled native child process or guarantee that a running render is healthy.


## Production preflight diagnostics

The **Production preflight** panel runs on demand through `GET /api/system/preflight`. It performs lightweight checks only:

- FFmpeg and FFprobe respond to `-version`.
- Remotion composition entry and installed CLI package exist.
- Ollama responds to `/api/tags` and the configured `OLLAMA_MODEL` is installed.
- The configured Whisper Python environment contains `faster-whisper` or `openai-whisper`.
- Pocket TTS has its configured Python environment, `pocket_tts`, `scipy`, `numpy`, model config, reference audio, and bridge script.

The check does not generate text, synthesize audio, transcribe files, render video, or download model weights. Edge TTS is reported as a warning because service availability requires an actual online synthesis request; the preflight intentionally does not make one.

Required failures are marked **blocked**. Optional Pocket TTS without its model config/reference audio is **not configured** and does not block Edge TTS jobs. Warnings do not automatically stop the worker or prevent job submission; this is an operator diagnostic, not an admission-control mechanism. Re-run it after changing environment variables or installing dependencies.
