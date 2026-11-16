# Asset Manager Architecture

## Scope

The Asset Manager is the catalog and lifecycle boundary for local media used by Remotion projects. This foundation defines the asset record contract and runtime validation. It does not yet scan folders, copy files, generate thumbnails, or expose a dashboard.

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
2. **Catalog repository** persists validated records and supports search/filter operations.
3. **Asset selector** chooses eligible media for a scene using tags, category, orientation, duration, and license state.
4. **Remotion adapter** resolves catalog IDs to local public paths at render preparation time.
5. **Dashboard API/UI** manages imports, metadata, previews, and lifecycle actions.

The catalog must not make network requests or download arbitrary media during Remotion rendering. Asset resolution happens before rendering so a render consumes stable, validated local inputs.

## Initial constraints

The first implementation targets one local user and one machine. Use a filesystem-backed media root and a lightweight local catalog database in a later implementation step. Do not introduce Redis, cloud object storage, or multi-user authorization until the workload requires them.
