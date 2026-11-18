# Production Output Library

The local dashboard exposes committed production outputs through the Output Library section.

## API

- `GET /api/outputs?limit=30&offset=0` lists output manifests, newest first. The response includes `items` and `hasMore`.
- `GET /api/outputs/:id/file` streams the managed output file. Single byte-range requests are supported so browser video previews can seek without downloading the full file.
- `POST /api/outputs/:id/verify` recomputes the SHA-256 checksum and compares it with the immutable manifest.

The file endpoint only serves files referenced by a valid output manifest. It rejects missing files, symbolic links, unexpected file sizes, and paths outside the managed output root. It does not expose arbitrary filesystem paths.

## Dashboard

The Output Library shows:
- video previews for MP4 and WebM outputs where browser support is available;
- file name, preset, size, QC status, creation time, and source job ID;
- a download link;
- an on-demand integrity verification action.

MOV and MKV outputs remain downloadable, but browser preview support is not guaranteed.

## Storage

The output root is controlled by `PRODUCTION_OUTPUT_DIR` and defaults to `data/outputs`. The dashboard and worker must use the same output directory. The dashboard remains bound to localhost; do not expose it directly to an untrusted network.

## Operational note

Checksum verification reads the entire output file and can take time for large videos. It is intentionally user-triggered rather than performed during every dashboard refresh.
