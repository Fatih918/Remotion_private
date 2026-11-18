# Output Idempotency and Crash Recovery

Production outputs use the batch job UUID as their stable output UUID. This enforces one registered output per job and makes retries safe after a process crash between output registration and queue completion.

## Registration protocol

1. Look up the manifest using the job UUID.
2. If it exists, verify its metadata and SHA-256 checksum, then return the existing record.
3. If no manifest exists, stage the rendered file under a unique temporary name and verify size, checksum, and source stability.
4. Publish the managed file with create-only hard-link semantics at `files/jobs/<job-id>.<extension>`.
5. Write and publish the manifest with create-only hard-link semantics at `manifests/<job-id>.json`.

A crash after file publication but before manifest publication leaves an orphan file. On retry, the manager may replace that unregistered regular file and publish a fresh verified artifact. A committed manifest is never silently replaced.

## Worker retry reconciliation

Before generating script, audio, subtitles, or video, the marketing handler checks for an output associated with the job. It returns that output only when preset/composition metadata matches and checksum verification succeeds. The worker can then complete the retried queue job without repeating expensive generation.

If a manifest exists but its file fails verification, the handler fails closed and requires manual reconciliation. It does not overwrite a committed or corrupted output automatically.

## Operational boundaries

- This protocol assumes the queue's current single-worker concurrency setting for marketing video jobs.
- Create-only file publication protects against accidental overwrite; it is not a distributed lock or a general multi-host storage protocol.
- The queue lease and heartbeat still govern worker ownership. Providers that do not accept an AbortSignal may finish their in-flight operation after cancellation or lease loss.
- Keep the SQLite database, output directory, workspace, and preset directory on persistent local storage. Back them up together.
