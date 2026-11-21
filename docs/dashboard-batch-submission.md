# Dashboard Batch Submission

The local dashboard can enqueue validated `marketing-video` jobs.

## Setup

Copy the example preset into the shared template directory used by both the dashboard and worker:

```powershell
New-Item -ItemType Directory -Force data/templates
Copy-Item examples/templates/marketing-vertical.json data/templates/marketing-vertical.json
```

The supported marketing handler currently requires:
- Composition: `MarketingVideo`
- Format: 720 × 1280 at 30 FPS
- Codec: H.264 or H.265 MP4
- Render concurrency: 1

## Run the services

Use two terminals from the repository root.

Terminal 1 — worker:

```powershell
npm run worker
```

Terminal 2 — dashboard:

```powershell
npm run dashboard
```

Open `http://127.0.0.1:4173`. Use **Create marketing video** to submit a job. The job appears in the queue and the worker processes it. The dashboard and worker must point to the same `BATCH_QUEUE_DB` and `TEMPLATE_PRESET_DIR`.

## Submission contract

`POST /api/jobs` accepts only the `marketing-video` job type with a validated marketing brief and an existing compatible preset ID. The API rejects unknown fields, invalid brief values, unsupported presets, non-JSON requests, bodies larger than 64 KB, and cross-origin browser requests. The default queue retry policy is three attempts.

`GET /api/presets` returns only presets supported by the current marketing-video worker.

The dashboard remains bound to `127.0.0.1`; it is a local operator interface, not an internet-facing service. This PR does not add authentication or remote access. Do not expose the dashboard port to a public network.

## Scheduled bulk submission

The **Bulk create videos** form accepts an optional local date/time. Leave it empty to enqueue immediately. When supplied, the dashboard converts the selected local time to an ISO-8601 timestamp and submits it with the entire batch.

`POST /api/jobs/bulk` accepts an optional `runAt` timestamp. The API rejects timestamps that are not valid ISO date-times or are not in the future. All jobs in that batch receive the same `nextRunAt`; the worker will leave them queued until they become due. Scheduling is persisted in SQLite, so restarting the dashboard or worker does not discard the scheduled time.

This is one-time scheduling for a batch, not a recurring schedule. The worker must be running when the scheduled time arrives to begin processing.
