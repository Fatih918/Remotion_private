# Batch worker storage protection

The worker checks free disk space before claiming each queued job. This admission guard complements the existing free-memory guard.

## Configuration

- `BATCH_MIN_FREE_DISK_MB`: minimum available disk space required on every watched write location. Defaults to `1024` MB. Set to `0` to disable disk admission checks.
- `BATCH_WORKSPACE_DIR`: workspace used for intermediate generation and Remotion renders.
- `PRODUCTION_OUTPUT_DIR`: managed production output location.
- `PUBLIC_DIR`: public asset directory; generated scene voiceovers are written below `voiceover/batch`.

The worker watches the resolved paths for the workspace, production output directory, and `PUBLIC_DIR/voiceover/batch`. Each directory is initialized at worker startup so filesystem capacity can be queried even before the first job.

## Behavior

- A job is not claimed when any watched filesystem has less free space than the configured threshold.
- The worker logs the blocked path and available/required megabytes once per low-space period.
- It polls again and automatically resumes admission after free space recovers.
- A failed filesystem capacity probe fails closed: the worker does not claim a job during that poll.
- If multiple watched directories are on the same volume, checking them is harmless; if they are on different volumes, each volume must satisfy the threshold.
- The threshold is a reserve, not a prediction of the next render's size. Disk usage can still grow while a job is running, and this guard does not interrupt an active render or guarantee that a volume cannot fill.
- This is a local single-worker admission safeguard, not a disk quota or reservation system.

Use `BATCH_MIN_FREE_DISK_MB=0` only when disk admission checks are intentionally disabled.
