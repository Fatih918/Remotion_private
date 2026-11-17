# Asset Manager Architecture

## Scope

The Asset Manager is the catalog and lifecycle boundary for local media used by Remotion projects. It defines validated asset records, local scanning/importing, and a filesystem-backed catalog repository. It does not yet generate thumbnails, extract rich media metadata, or expose a dashboard.

## Storage model

- Original media files live in a configurable local asset root.
- Catalog records store normalized relative paths, never absolute machine paths.
- Asset IDs are UUIDs and remain stable if a file is renamed or moved.
- SHA-256 checksums identify duplicate file content independently of filenames.
- Media metadata is descriptive; the original file remains the source of truth.
- Tags are unique within an asset. Categories use lowercase kebab-case slugs.

## Rights and provenance

Every asset record must include source and license metadata.

- `source.type` distinguishes uploaded, generated, and stock media.
- `license.status` is explicit: verified, unknown, or restricted.
- Unknown or restricted rights must not be treated as approved for publishing.
- Source and license URLs are provenance references, not proof that usage is permitted.

## Lifecycle

- `available`: catalog entry is eligible for selection, subject to license checks.
- `missing`: catalog entry exists but its file is not present at the expected path.
- `archived`: intentionally removed from active selection without deleting history.
- `quarantined`: file failed integrity or safety checks and must not be selected.

## Planned boundaries

1. **Asset scanner/importer** discovers files, calculates checksums, and extracts metadata.
2. **Catalog repository** persists validated records as atomic JSON files and supports search/filter operations.
3. **Asset selector** chooses eligible media for a scene using tags, category, orientation, duration, and license state.
4. **Remotion adapter** resolves catalog IDs to local public paths at render preparation time.
5. **Dashboard API/UI** manages imports, metadata, previews, and lifecycle actions.

The selector defaults to verified-license assets only. Unknown licenses can be included explicitly for draft workflows, but restricted licenses are always excluded. Selection is deterministic: score ties are broken by most recently updated record, then UUID. No match is represented by a null selection rather than silently choosing an unsuitable asset.\n\nThe catalog must not make network requests or download arbitrary media during Remotion rendering. Asset resolution happens before rendering so a render consumes stable, validated local inputs.

## Initial constraints

The first implementation targets one local user and one machine. Media files live in a filesystem-backed root; catalog records live as one validated JSON file per asset. This avoids a database service or new native dependency at the current scale. The repository is intended for a single local application process; multi-process write coordination and database-backed indexing are future concerns. Do not introduce Redis, cloud object storage, or multi-user authorization until the workload requires them.


## Local scanning and importing

The first importer implementation is deliberately local-only:

- `scanAssetDirectory(directoryPath)` recursively discovers supported image, video, and audio extensions.
- Hidden entries and symbolic links are skipped. Unsupported files, empty files, and files above the configured size limit are ignored.
- Each discovered file receives a streaming SHA-256 checksum; the scanner does not load the complete media file into memory.
- `importAssetFile(scannedFile, { assetRoot })` re-checks the source, copies it into a kind-specific managed folder, verifies the copied checksum, and returns a validated catalog record.
- Imported files default to `license.status = "unknown"`; importing a file does not grant publishing rights.
- The importer does not download remote URLs, execute media, overwrite source files, or persist records to a database. Catalog persistence and duplicate detection are later steps.

The default scanner limits are 1 GiB per file and 5,000 supported files per scan. Callers can lower or raise these limits explicitly.


## Batch production queue

The local batch queue is a separate SQLite-backed subsystem; the asset catalog remains filesystem-backed JSON. This keeps job state, retries, worker leases, and execution logs transactional without turning asset metadata into a database migration.

- Database file is configured by the application and should live outside source control (for example, under a local `data/` directory).
- Jobs persist their type, JSON payload, status, progress, attempt count, retry limit, timestamps, worker ownership, and lease expiry.
- Supported states are `queued`, `processing`, `completed`, `failed`, and `cancelled`.
- `claimNext` uses an immediate SQLite transaction so concurrent workers cannot claim the same queued job.
- The queue enforces a configurable global active-job cap (default: 1) in the database transaction. Keep this at 1 on the current 8 GB RAM machine until real render profiling justifies increasing it.
- Workers must renew their lease through `updateProgress`. On application startup, call `recoverExpiredJobs` before starting workers; expired jobs are re-queued while attempts remain, otherwise marked failed.
- Failed jobs retry up to their configured attempt limit. Retry delay is supplied by the caller so a future scheduler can implement backoff.
- Queued jobs can be cancelled immediately. Processing jobs use cooperative cancellation: the worker must periodically call `isCancellationRequested` and stop its work, then call `markCancelled`. A worker that finishes after a cancellation request is marked cancelled by `complete`.
- Logs are persisted separately and cascade-delete with their parent job.

### Runtime requirement

The first implementation uses Node's built-in `node:sqlite` API to avoid a native npm dependency and a separate SQLite installation. It requires Node.js 22.13.1 or newer in the supported 22.x line, or Node.js 24+. Node 22 exposes this API as experimental, so keep the queue behind this feature boundary and validate behavior on the actual Windows runtime before relying on it for unattended production runs. The database uses WAL mode, foreign keys, and a 5-second busy timeout.
