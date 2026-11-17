# Batch worker and pipeline orchestration

## Worker runtime

`BatchWorker` claims due jobs from `SqliteBatchJobQueue`, dispatches by job type, and owns the job until it completes, fails, or is cancelled. It exposes a cooperative context with:

- `reportProgress()` to update progress and renew the worker lease.
- `log()` to append job logs.
- `throwIfCancelled()` to check the persisted cancellation request and abort the handler signal.
- A retry delay policy; attempt limits and final status remain controlled by the queue.

The worker calls `recoverExpiredJobs()` once when its polling loop starts. The default polling interval is 1 second, lease is 60 seconds, and retry delay is 5 seconds. Keep queue concurrency at 1 for the current local media-generation workload.

Shutdown is graceful: `stop()` prevents another job from being claimed but lets the active handler finish. A handler must call `throwIfCancelled()` between long-running steps to respond promptly to dashboard cancellation. External child processes should also be terminated when the supplied AbortSignal fires.

## Pipeline orchestration

`BatchPipeline` runs explicitly registered stages in order, passes each stage's state to the next, checks cancellation between stages, writes stage logs, and maps completed stages to progress percentages. `createPipelineHandler()` adapts a pipeline into a queue handler.

Example:

```ts
const pipeline = new BatchPipeline([
  { name: "generate-script", run: generateScript },
  { name: "generate-voiceover", run: generateVoiceover },
  { name: "render", run: renderVideo },
  { name: "quality-check", run: runQualityCheck },
  { name: "register-output", run: registerOutput },
]);

const worker = new BatchWorker({
  queue,
  handlers: {
    "marketing-video": createPipelineHandler(pipeline, createInitialState),
  },
});
await worker.start();
```

Each stage is injected deliberately. This keeps external processes and provider configuration out of the queue implementation and allows deterministic unit tests.

## Current scope and limitations

This PR adds the worker runtime and reusable sequential pipeline engine. It does not yet ship a production `marketing-video` handler that wires the existing Ollama, Edge TTS, Whisper, asset selector, Remotion CLI, QC, and output manager together. That adapter is a separate integration step and must be validated against the local Windows toolchain (Python/Whisper, FFmpeg/FFprobe, Ollama, Edge TTS, and Remotion) before claiming end-to-end batch production.

The SQLite queue uses Node's built-in `node:sqlite`; run on the repository's supported Node 22.13.1+ runtime. Keep worker concurrency at 1 on the current 8 GB RAM / integrated-GPU machine until memory and render stability are measured.