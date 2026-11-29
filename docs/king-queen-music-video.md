# King & Queen — Word-by-Word Kinetic Typography Music Video

This Remotion composition turns the supplied **King and Queen x Choose Your Fighter** track into a text-only kinetic typography music video. Character illustrations are not used.

## Motion-language pass

The composition adopts selected principles from Barty-Bart's `motion-graphics` skills without replacing the existing Remotion architecture:

- A persistent accent capsule remains mounted across the composition and acts as a continuous visual thread between word cues.
- The capsule's scale and rotation respond to the existing 123.046875 BPM beat phase, so the graphic pulse is deterministic at every rendered frame.
- The supplied song remains the soundtrack; no synthetic replacement music or unlicensed sound effects are introduced.
- The existing Remotion frame function remains deterministic and render-safe. No browser timers, CSS animation state, or frame-history dependency is added.

This is a focused adaptation for a 169.4-second lyric video, not a copy of the repository's 15-second product-promo template. The one-shape continuity principle and beat-reactive motion are used where they fit the music-video format.

## Word synchronization

- The exact lyric wording and line-level timestamps are stored in `src/compositions/king-queen-lyrics.ts`.
- The supplied transcript provides timestamps per lyric line, not per individual word. Word-level timing is therefore estimated by splitting each line's interval across its words, weighted by a simple English syllable-count heuristic.
- Each word appears individually, replacing the previous word. Words are not displayed as a complete lyric line.
- The first word in each line starts at the first 30 FPS frame at or after that line's supplied timestamp.
- The final lyric line has no following line timestamp. Its three words are assigned a 2.6-second display window, based on the preceding short lyric interval; the rest of the composition continues with the kinetic background and music.
- The composition remains 5,082 frames (169.4 seconds). The supplied transcript's final cue begins at 02:30.40.
- Beat timing remains approximately 123.046875 BPM and drives background pulses and graphic accents. Word changes are driven by the derived word timeline.

## Word transitions and emphasis

Word entrances rotate through seven motion treatments:

- Slide-up
- Horizontal mask reveal
- Scale-pop with blur
- Directional slide with skew
- 3D rotate-in
- Tracking expansion
- Short glitch entrance

Selected words such as **lover**, **fighter**, **designer**, **butterfly**, **tiger**, **queen**, **sword**, **throne**, and **royalty** receive accent-color emphasis. The editorial paper, charcoal, red, and muted-purple palettes, graphic slashes, grids, circles, frame details, and rhythmic bar indicators remain in place.

## Timing limitation

The supplied timestamps do not identify the exact spoken/sung onset of each word. The syllable-weighted interpolation is a practical approximation, not phoneme-level or manually verified word alignment. For frame-accurate karaoke synchronization, provide a word-level timestamp transcript (for example, one start time per word) or run forced alignment against the exact audio.

## Add the supplied audio

The audio file is not committed by this change. Copy the MP3 into:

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

Run a local render and inspect word timing, text fit, transition variety, and the final audio tail before publishing.


- The exact lyric wording and line-level timestamps are stored in `src/compositions/king-queen-lyrics.ts`.
- The supplied transcript provides timestamps per lyric line, not per individual word. Word-level timing is therefore estimated by splitting each line's interval across its words, weighted by a simple English syllable-count heuristic.
- Each word appears individually, replacing the previous word. Words are not displayed as a complete lyric line.
- The first word in each line starts at the first 30 FPS frame at or after that line's supplied timestamp.
- The final lyric line has no following line timestamp. Its three words are assigned a 2.6-second display window, based on the preceding short lyric interval; the rest of the composition continues with the kinetic background and music.
- The composition remains 5,082 frames (169.4 seconds). The supplied transcript's final cue begins at 02:30.40.
- Beat timing remains approximately 123.046875 BPM and drives background pulses and graphic accents. Word changes are driven by the derived word timeline.

## Word transitions and emphasis

Word entrances rotate through seven motion treatments:

- Slide-up
- Horizontal mask reveal
- Scale-pop with blur
- Directional slide with skew
- 3D rotate-in
- Tracking expansion
- Short glitch entrance

Selected words such as **lover**, **fighter**, **designer**, **butterfly**, **tiger**, **queen**, **sword**, **throne**, and **royalty** receive accent-color emphasis. The editorial paper, charcoal, red, and muted-purple palettes, graphic slashes, grids, circles, frame details, and rhythmic bar indicators remain in place.

## Timing limitation

The supplied timestamps do not identify the exact spoken/sung onset of each word. The syllable-weighted interpolation is a practical approximation, not phoneme-level or manually verified word alignment. For frame-accurate karaoke synchronization, provide a word-level timestamp transcript (for example, one start time per word) or run forced alignment against the exact audio.

## Add the supplied audio

The audio file is not committed by this change. Copy the MP3 into:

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

Run a local render and inspect word timing, text fit, transition variety, and the final audio tail before publishing.
