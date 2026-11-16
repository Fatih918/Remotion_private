# Voice-over generation

The voice-over workflow converts a validated marketing script JSON file into an MP3 artifact using ElevenLabs. It runs before Remotion rendering; compositions should consume the finished audio file and must not invoke TTS.

## Configure the API key

Create an API key in your ElevenLabs account, then set it in the local PowerShell session. Do not commit the key or place it in a JSON brief.

```powershell
$env:ELEVENLABS_API_KEY = "your-api-key"
```

## Generate audio

Generate a script using the existing workflow:

```powershell
npm run generate:script -- --input examples/marketing-brief.example.json
```

Then generate the voice-over. You must supply the voice ID from your ElevenLabs account:

```powershell
npm run generate:voiceover -- --input out/generated-marketing-script.json --voice-id <voice-id>
```

Defaults:
- Output: `public/voiceover/marketing-voiceover.mp3`
- Model: `eleven_multilingual_v2`
- Format: MP3

Override the output path or model when needed:

```powershell
npm run generate:voiceover -- --input out/generated-marketing-script.json --voice-id <voice-id> --output public/voiceover/campaign-01.mp3 --model eleven_multilingual_v2
```

The generated narration follows this order: hook, problem, solution, benefits, and call to action. The CLI validates the input against the marketing video schema before calling ElevenLabs.

## Architecture

- `TextToSpeechProvider` is the provider boundary.
- `ElevenLabsProvider` is the ElevenLabs adapter.
- The CLI owns file input, validation, narration assembly, and output selection.
- API keys are read from `ELEVENLABS_API_KEY`; they are never stored in source files.
- Provider requests are injectable for deterministic tests.
- The audio file is a build artifact; it is not generated during Remotion preview or render.
