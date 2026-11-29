# King & Queen — Kinetic Typography Music Video

This Remotion composition turns the supplied **King and Queen x Choose Your Fighter** track into a text-only kinetic typography music video. Character illustrations have been removed.

## Visual direction

- 16:9 editorial motion-graphics layout based on the supplied reference video.
- Alternating paper, charcoal, red, and muted-purple palettes.
- Oversized typography, rapid word changes, scale/position/rotation transitions, graphic slashes, grids, circles, frame details, and rhythmic bar indicators.
- The main word changes on each beat; supporting typography and accent elements animate on beat subdivisions.
- Beat timing is based on analysis of the supplied MP3: approximately 123.046875 BPM, with a measured duration of 169.378 seconds.
- This is beat-grid synchronization, not lyric transcription or sample-accurate audio-reactive analysis.

## Add the supplied audio

The audio file is not committed by this change. Copy the MP3 supplied in the conversation into:

```text
public/audio/king-and-queen.mp3
```

Keep the filename exactly as shown. The composition references it through Remotion's `staticFile()`.

## Render

```powershell
npx remotion render src/index.ts KingQueenMusicVideo out/king-queen-music-video.mp4 --codec=h264 --concurrency=1
```

## Composition

- ID: `KingQueenMusicVideo`
- Resolution: 1920 × 1080
- Frame rate: 30 FPS
- Duration: 5,082 frames (169.4 seconds)
- Audio source: `public/audio/king-and-queen.mp3`

The composition duration is aligned to the supplied MP3's measured duration, rounded up to the next 30 FPS frame. Run a local render and inspect the full timeline and final audio tail before publishing.
