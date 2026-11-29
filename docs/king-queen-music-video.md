# King & Queen — Anime Music Video

This Remotion composition turns the supplied **King and Queen x Choose Your Fighter** track into a full-length kinetic typography / anime-character music visual.

## Visual direction

- 16:9 editorial motion-graphics layout based on the supplied reference video.
- Alternating paper, charcoal, and red scenes; oversized typography; thin technical frame details; UI labels; particles and a beat-reactive waveform.
- Original vector anime-style King and Queen characters are drawn in the composition, so no third-party character artwork is required.
- Scene changes are arranged around the track's approximate 123 BPM pulse. The music itself is not modified.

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

The duration is aligned to the supplied MP3's measured duration (169.378 seconds, rounded up to the next 30 FPS frame). Run a local render and inspect the final audio tail before publishing.
