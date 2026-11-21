# Batch-level cancellation

The dashboard exposes `POST /api/batches/:batchId/cancel` to cancel all unfinished jobs in a batch.

Cancellation is performed in a single SQLite write transaction:

- Queued jobs transition immediately to `cancelled` and receive a completion timestamp.
- Processing jobs receive `cancel_requested = 1`; their worker must observe the cancellation signal and stop cooperatively.
- Jobs already completed, failed, cancelled, or already carrying a cancellation request are left unchanged.

The endpoint returns counts for newly cancelled queued jobs, newly requested active cancellations, previously requested active cancellations, and jobs that were already terminal. Repeating the request is safe and reports the current state without resetting completed work.

This operation does not forcibly terminate a worker process. The existing worker cancellation and renderer process-shutdown paths remain responsible for stopping active work.
