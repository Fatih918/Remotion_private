# Dashboard Asset Library Management

The local production dashboard can scan a configured import inbox, copy supported media into the managed asset library, register catalog metadata, and run FFprobe/FFmpeg processing.

## Default directories

- `ASSET_INBOX_DIR`: `data/assets/inbox` — drop zone for files awaiting import
- `ASSET_ROOT`: `data/assets/library` — managed source media copied by the importer
- `ASSET_CATALOG_DIR`: `data/assets/catalog` — one validated JSON catalog record per asset
- `ASSET_THUMBNAIL_DIR`: `public/asset-thumbnails` — generated thumbnails

The dashboard and worker must share the same `ASSET_CATALOG_DIR` and `ASSET_ROOT`. The worker uses the catalog and library to select assets for video scenes.

## Import workflow

1. Start the dashboard with `npm run dashboard`.
2. Copy supported media files into `data/assets/inbox` (subfolders are scanned recursively).
3. Open Asset Library and choose **Scan import inbox**.
4. Set category and optional tags using lowercase kebab-case.
5. Set the license status. Unknown is the safe default. Choose Verified only when you have evidence of ownership or a license, and provide a license/ownership label.
6. Click Import on the intended file.
7. In the catalog card, choose **Process metadata** to extract dimensions, duration, frame rate, and generate a thumbnail. This requires FFprobe and FFmpeg to be installed and available on PATH, or configured through `FFPROBE_PATH` and `FFMPEG_PATH`.

The importer copies media into the managed library and leaves the inbox source untouched. It verifies the copied file against the scanned size and SHA-256 checksum. Duplicate content already registered in the catalog is rejected by checksum.

## Supported media

The scanner supports JPG/JPEG, PNG, WebP, GIF, MP4, MOV, WebM, MKV, MP3, WAV, M4A, AAC, and OGG. Files larger than 1 GiB and unsupported file types are skipped. The scanner does not follow symlinks.

## License policy

- Unknown: imported but excluded by default from marketing scene selection.
- Verified: requires a non-empty license/ownership label and is eligible under the default verified-only selection policy.
- Restricted: retained in the catalog for tracking but excluded from selection.

The dashboard records the license information entered by the operator; it does not independently prove that a license claim is valid. Do not mark third-party media as verified without confirming its usage rights.

## Safety and operational boundaries

- The dashboard is bound to `127.0.0.1`; do not expose it publicly.
- The import API accepts only a relative path returned by a scan of the configured inbox. It does not accept arbitrary filesystem paths from the browser.
- The source file is never moved or deleted.
- Processing invokes local FFprobe/FFmpeg binaries. Install them from a trusted source and keep their paths configured correctly.
- This feature manages local media; it does not download stock footage or upload files from the browser.
