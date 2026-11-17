# Asset Processing Pipeline

The processing service enriches an already-imported catalog record with media metadata and, for visual assets, a JPEG thumbnail.

## Requirements

- FFmpeg and ffprobe must be installed and available on PATH, or configured with `FFMPEG_PATH` and `FFPROBE_PATH`.
- Original media remains in the managed asset root. Processing never modifies source files.
- Thumbnail output is written to a separate configured directory.

## API

`processAssetRecord(record, options)` probes the media file and returns an updated record. `processAndUpdateAsset(record, catalog, options)` persists the processed record through the catalog repository.

The metadata extractor records dimensions, duration, and frame rate when available. Images and videos receive a JPEG thumbnail; audio files receive duration metadata only.

Processing is explicit and local. It does not download remote assets, infer license rights, or mark unknown licenses as verified. FFmpeg/ffprobe failures are surfaced to the caller; no fake metadata or thumbnail is generated.
