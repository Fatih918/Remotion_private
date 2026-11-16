# Voice-over generation and Remotion integration

The voice-over workflow converts a validated marketing script JSON file into five MP3 assets using Microsoft Edge's online text-to-speech service through the `node-edge-tts` package. Each visual scene has its own audio file so Remotion can match scene timing to the spoken duration.

## Requirements

- Node.js version supported by this repository.
- An active internet connection.
- No ElevenLabs account, API key, or paid subscription is required.

Edge TTS is an online service, not an offline/local model. Availability, rate limits, and service behavior are controlled by Microsoft and may change.

## Generate the script

```powershell
npm run generate:script -- --input examples/marketing-brief.example.json
```

## Generate scene voice-overs

```powershell
npm run generate:voiceover -- --input out/generated-marketing-script.json
```

The command generates these files:

- `public/voiceover/marketing-video/hook.mp3`
- `public/voiceover/marketing-video/problem.mp3`
- `public/voiceover/marketing-video/solution.mp3`
- `public/voiceover/marketing-video/benefits.mp3`
- `public/voiceover/marketing-video/callToAction.mp3`

It also writes the composition props, including the relative audio paths, to `out/generated-marketing-video-props.json`.

## Render the video

```powershell
npx remotion render src/index.ts MarketingVideo out/marketing-video.mp4 --props=out/generated-marketing-video-props.json --codec=h264 --concurrency=1
```

The `MarketingVideo` composition uses `calculateMetadata` and Mediabunny to read the duration of each MP3 before rendering. Each scene's duration is rounded up to the next frame at 30 FPS, and the scene sequence and its audio track use the same frame duration. The total composition duration is the sum of the five scene durations.

If no `voiceover` paths are present in the props, the composition retains its original 45-second timing and renders without voice-over audio.

## Options

```powershell
npm run generate:voiceover -- --input out/generated-marketing-script.json --voice id-ID-GadisNeural --lang id-ID
```

- `--voice`: Edge TTS voice (default: `id-ID-ArdiNeural`).
- `--lang`: voice locale (default: `id-ID`).
- `--output-dir`: audio output directory; it must remain inside `public/`.
- `--props-output`: generated composition props path.

Indonesian voices:
- `id-ID-ArdiNeural` — Indonesian male voice.
- `id-ID-GadisNeural` — Indonesian female voice.

## Architecture

- `TextToSpeechProvider` is the provider boundary.
- `EdgeTTSProvider` is the Microsoft Edge TTS adapter.
- The CLI validates the script, generates each scene sequentially, and writes composition props only after all five audio files succeed.
- Remotion reads static audio assets; TTS is never invoked during preview or render.
- `calculateMetadata` measures audio duration before rendering and passes frame durations into the composition.
