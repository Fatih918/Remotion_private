# Voice-over generation

The voice-over workflow converts a validated marketing script JSON file into an MP3 artifact. It runs before Remotion rendering; compositions should consume the finished audio file and must not invoke TTS.

## Install Edge TTS

Install the Python package in the environment used by this project:

```powershell
python -m pip install edge-tts
```

If the `python` command does not point to the intended Python installation, pass its executable with `--python`.

## Generate audio

First generate a script using the existing workflow:

```powershell
npm run generate:script -- --input examples/marketing-brief.example.json
```

Then generate the voice-over:

```powershell
npm run generate:voiceover -- --input out/generated-marketing-script.json
```

Defaults:
- Output: `out/marketing-voiceover.mp3`
- Indonesian voice: `id-ID-GadisNeural`
- Python executable: `python`

Choose another installed Edge TTS voice when needed:

```powershell
npm run generate:voiceover -- --input out/generated-marketing-script.json --voice id-ID-ArdiNeural
```

The generated narration follows this order: hook, problem, solution, benefits, and call to action. The CLI validates the input against the marketing video schema before invoking TTS.

## Architecture

- `TextToSpeechProvider` is the provider boundary.
- `EdgeTtsProvider` is the Edge TTS adapter.
- The CLI owns file input, validation, narration assembly, and output selection.
- Provider execution is injectable for deterministic tests.
- The audio file is a build artifact; it is not generated during Remotion preview or render.
