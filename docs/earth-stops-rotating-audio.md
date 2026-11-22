# Earth Stops Rotating — Audio Design

The composition uses three independent audio layers:

- Voice-over: remains at full level and is the foreground.
- Background music: original procedural ambient-cinematic bed, automatically ducked under narration.
- Sound effects: short scene cues for the opening, rotation, sudden stop, inertia, speed, ocean, day/night transition, and outro.

## Generate the audio assets

The WAV files are intentionally generated locally rather than committed as opaque binaries. This keeps the source reproducible and makes the audio original; no third-party samples or music are downloaded.

From the repository root, run:

```powershell
py -3.11 scripts/generate-earth-stops-rotating-audio.py
```

The script uses only Python's standard library and writes eight WAV files to:

```text
public/audio/earth-stops-rotating/
```

The existing eight voice-over WAV files must remain in the same directory.

## Render

```powershell
npm run lint
npx remotion render src/index.ts EarthStopsRotating out/earth-stops-rotating.mp4 --codec=h264 --concurrency=1
```

## Mixing notes

- Voice-over stays at volume 1.
- Background music is approximately 0.13 while narration is active and 0.20 in narration gaps, with a 1.5-second fade-in and 2.5-second fade-out.
- SFX levels are individually configured in the audio cue module.
- Cue positions use the composition's 30 FPS frame timeline.

These are initial mix levels. Final loudness and perceived balance must be checked from the rendered MP4 on the target speakers/headphones; Remotion volume values are linear gains, not calibrated LUFS targets.
