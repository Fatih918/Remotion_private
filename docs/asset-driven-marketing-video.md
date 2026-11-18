# Asset-Driven Marketing Video Scenes

The marketing-video batch handler can now attach catalog images or footage to individual scenes. Text, narration, subtitles, and Remotion rendering remain in the existing pipeline; asset selection is an optional pre-render stage.

## Storage configuration

The worker reads:

- `ASSET_CATALOG_DIR` — catalog JSON records; default `data/assets/catalog`
- `ASSET_ROOT` — imported media root; default `data/assets/library`

The catalog and asset root are separate. A record's `storagePath` is resolved relative to `ASSET_ROOT`. Imported files should remain in that managed root and must not be renamed or modified outside the asset manager.

Expected layout example:

```text
data/assets/
  catalog/
    <asset-uuid>.json
  library/
    image/
      <asset-uuid>.jpg
    video/
      <asset-uuid>.mp4
```

The worker and dashboard should use the same `ASSET_CATALOG_DIR`. Only the worker needs `ASSET_ROOT`.

## Dashboard submission

The Create marketing video form has optional category and tag fields for each scene:

- Hook
- Problem
- Solution
- Benefits
- Call to action

Select a common media kind (image or video), orientation, and license policy. Leave a scene's category empty to use the existing text-only background for that scene.

For every configured scene, the selector searches available catalog records by exact category and all required tags. It excludes restricted assets. The default license policy is `verified-only`; `allow-unknown` permits unknown licenses but still excludes restricted assets. Each scene must resolve to a different asset within the same job.

The selected file is copied into `public/managed-assets/<job-id>/` before Remotion starts. Its size and SHA-256 checksum are verified against the catalog record. The composition props contain only a relative public path, media kind, and asset ID; they do not expose the original asset-root path.

## Rendering behavior

The MarketingVideo composition supports both image and video backgrounds per scene. Video backgrounds are muted and cropped to fill the portrait composition. Existing scene timing, voice-over, subtitles, text overlays, and output QC remain unchanged.

If a requested scene has no eligible asset, its file is missing/changed, or checksum verification fails, the job fails before script generation or rendering. It does not silently substitute an unrelated asset.

## Operational notes

- Only JPG, JPEG, PNG, WebP, and GIF image files are accepted for image scenes.
- Only MP4, MOV, WebM, and MKV files are accepted for footage scenes.
- Asset selection requires an available catalog record. By default it also requires a verified license.
- The dashboard does not upload media. Import and process assets using the existing asset scanner/importer and processing workflow before submitting a job.
- The local dashboard remains bound to localhost. Do not expose it publicly.
