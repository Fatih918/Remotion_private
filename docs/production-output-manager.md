# Production Output Manager

## Responsibility

The output manager takes a completed render from a temporary/staging location and registers an immutable, managed artifact. It does not start Remotion renders or claim that a render passed quality control.

## Layout

```text
<output-root>/
  files/
    YYYY/MM/
      <preset-id>-<output-uuid>.<ext>
  manifests/
    <output-uuid>.json
```

The output root is configurable by the caller and should be outside source control. Supported output extensions are MP4, WebM, MOV, and MKV. Manifest paths are normalized relative paths; no machine-specific absolute path is persisted.

## Registration

`ProductionOutputManager.register()` validates the job UUID, preset slug, composition ID, file type, and QC status. It requires a non-empty regular source file, copies it into managed storage, verifies byte size and SHA-256, then writes a manifest using an exclusive hard link. The source render is not deleted or modified.

The manifest records the job and preset association, composition ID, MIME type, file size, SHA-256 checksum, QC status, and creation time. QC status defaults to `not-run`; the manager does not execute QC itself.

## Operations

- `getById(id)`: retrieve and validate one manifest.
- `list({ limit, offset, jobId })`: list manifests newest-first.
- `verify(id)`: verify the managed file exists and matches its recorded size and SHA-256 checksum.

The manager does not delete artifacts, clean staging directories, upload to cloud storage, or automatically connect queue jobs to a render worker. Those are separate orchestration/lifecycle responsibilities.
