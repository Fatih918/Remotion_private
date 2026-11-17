# Video Quality Control

The QC command validates a rendered MP4 artifact and writes a machine-readable JSON report. It is designed to run after Remotion rendering and before a batch job is marked complete.

## Usage

```powershell
npm run qc -- --input out/marketing-video.mp4 --props out/generated-marketing-video-props.json
```

Optional arguments:

- `--report <path>`: report output path (default: `out/qc-report.json`)
- `--ffprobe <path>`: explicit ffprobe executable path
- `--help`: show usage

The checker uses `FFPROBE_PATH` when set, otherwise it looks for `ffprobe` on PATH. Install FFmpeg (which includes ffprobe) for full media inspection. If ffprobe is unavailable, the report marks deep checks as warnings rather than pretending they passed.

## Checks

- File exists, is a regular file, and is non-empty
- MP4 `ftyp` container signature
- Composition props conform to the marketing video schema
- Video stream exists
- Output resolution is 720×1280 by default
- Frame rate is 30 FPS by default
- Audio stream exists when voice-over props are supplied
- Rendered duration matches measured composition duration when `voiceoverDurationsInFrames` is present
- Subtitle cue text and frame ordering; cue end frames are also checked against measured scene duration when available

The expected resolution, FPS, and duration tolerance are configurable through the programmatic `runVideoQualityCheck` API.

## Report and exit code

The JSON report contains an overall `passed`, `warning`, or `failed` status and individual check results. The CLI exits with code 1 only when a check fails. Warnings are non-fatal but must be reviewed before unattended production.

## Limitations

- This does not perform perceptual video quality checks (black-frame detection, visual similarity, speech intelligibility, clipping, or loudness analysis).
- Audio validation currently checks for an audio stream, not whether every narration scene is audible or synchronized.
- Subtitle validation checks generated cue structure and timing, not visual readability or exact speech alignment.
- ffprobe is an external FFmpeg executable, not an npm dependency.
