# King & Queen — Timestamped Lyric Kinetic Typography Music Video

This Remotion composition turns the supplied **King and Queen x Choose Your Fighter** track into a text-only kinetic typography music video. Character illustrations have been removed.

## Lyric synchronization

- The on-screen lyric copy follows the supplied timestamped transcript in `src/compositions/king-queen-lyrics.ts`.
- Each lyric cue becomes active at the first 30 FPS frame at or after its supplied timestamp and remains visible until the next cue begins.
- The supplied transcript contains 35 cues, beginning at 00:00.44 and ending at 02:30.40.
- The composition remains 5,082 frames (169.4 seconds), matching the previously measured MP3 duration. The final lyric cue remains on screen through the remaining audio tail; confirm against the actual MP3 during local playback.
- Beat timing remains approximately 123.046875 BPM and drives the background pulse and graphic accents. Lyric changes are driven by the supplied timestamps, not by the beat grid.

## Lyric transitions

Lyric entrances cycle through seven distinct motion treatments:

- Slide-up
- Horizontal mask reveal
- Scale-pop with blur
- Directional slide
- 3D rotate-in
- Tracking expansion
- Short glitch entrance

The editorial paper, charcoal, red, and muted-purple palettes, graphic slashes, grids, circles, frame details, and rhythmic bar indicators are retained. The visible lyric copy is not paraphrased.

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

Run a local render and inspect lyric timing, text fit, transitions, and the final audio tail before publishing.
