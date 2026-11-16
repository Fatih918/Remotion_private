# Voice-over generation

The voice-over workflow converts a validated marketing script JSON file into an MP3 artifact using Microsoft Edge's online text-to-speech service through the `node-edge-tts` Node.js package. It runs before Remotion rendering; compositions should consume the finished audio file and must not invoke TTS.

## Requirements

- Node.js version supported by this repository.
- An active internet connection.
- No ElevenLabs account, API key, or paid subscription is required.

Edge TTS is an online service, not an offline/local model. Availability, rate limits, and service behavior are controlled by Microsoft and may change.

## Generate audio

Generate a script using the existing workflow:

```powershell
npm run generate:script -- --input examples/marketing-brief.example.json
```

Then generate the voice-over:

```powershell
npm run generate:voiceover -- --input out/generated-marketing-script.json
```

Defaults:
- Provider: Edge TTS
- Voice: `id-ID-ArdiNeural`
- Locale: `id-ID`
- Output: `public/voiceover/marketing-voiceover.mp3`
- Format: MP3, 24 kHz, 96 kbit/s mono

Choose another voice or output path when needed:

```powershell
npm run generate:voiceover -- --input out/generated-marketing-script.json --voice id-ID-GadisNeural --lang id-ID --output public/voiceover/campaign-01.mp3
```

The narration follows this order: hook, problem, solution, benefits, and call to action. The CLI validates the input against the marketing video schema before synthesizing audio.

## Architecture

- `TextToSpeechProvider` is the provider boundary.
- `EdgeTTSProvider` is the Microsoft Edge TTS adapter.
- The CLI owns file input, validation, narration assembly, voice selection, and output selection.
- Provider construction is injectable for deterministic tests.
- The audio file is a build artifact; it is not generated during Remotion preview or render.

## Voice selection

Use Microsoft Edge neural voice names. Indonesian defaults:
- `id-ID-ArdiNeural` — Indonesian male voice.
- `id-ID-GadisNeural` — Indonesian female voice.

The provider can be replaced later without changing the workflow contract.
