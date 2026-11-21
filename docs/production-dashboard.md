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

- This dashboard does not create batch jobs yet.
- The batch queue does not have a production worker connected to the script, Edge TTS, Whisper, and Remotion pipeline yet. A queued job will remain queued until that worker is implemented and started.
- No authentication is configured. The server is therefore restricted to loopback access.
- Asset cards currently show catalog metadata, not generated thumbnails or media previews.
- The queue uses Node's built-in `node:sqlite`; verify the actual Windows runtime before unattended production use.


## Manual retry of failed jobs

A failed job can be manually requeued from its job detail panel in the dashboard. Manual retry resets the attempt counter and progress, clears the previous terminal error state, and retains the original job payload and preset selection. The job then follows the normal worker pipeline, including QC and idempotent output recovery. Only jobs in the `failed` state can be manually retried; completed, cancelled, queued, and processing jobs cannot use this action.
