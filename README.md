# Remotion video

<p align="center">
  <a href="https://github.com/remotion-dev/logo">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://github.com/remotion-dev/logo/raw/main/animated-logo-banner-dark.apng">
      <img alt="Animated Remotion Logo" src="https://github.com/remotion-dev/logo/raw/main/animated-logo-banner-light.gif">
    </picture>
  </a>
</p>

Welcome to your Remotion project!

## Commands

**Install Dependencies**

```console
npm i --loglevel=error
```

**Start Preview**

```console
npm run dev
```

**Render video**

```console
npx remotion render
```

**Upgrade Remotion**

```console
npx remotion upgrade
```

## Local voice-over and subtitles

The marketing voice-over workflow uses Edge TTS for audio and local Whisper for subtitle timing. Edge TTS needs an internet connection; Whisper runs on the local CPU and does not use a paid transcription API. The transcription script supports both `faster-whisper` and `openai-whisper`, preferring `faster-whisper` when both are installed.

Install one supported Whisper package in the same Python environment used by the workflow. `faster-whisper` is preferred for CPU inference because the workflow uses int8 mode:

```powershell
python -m pip install -U faster-whisper
python -c "import faster_whisper; print('faster-whisper is ready')"
```

Alternatively, use OpenAI Whisper:

```powershell
python -m pip install -U openai-whisper
python -c "import whisper; print('OpenAI Whisper is ready')"
ffmpeg -version
```

OpenAI Whisper requires FFmpeg to be installed and available on `PATH`. The default model is `base`; use `--whisper-model tiny` on a lower-memory machine or `--whisper-model small` if you have sufficient memory and want higher transcription accuracy. The first run downloads the selected model.

Generate the scene audio and subtitle tracks:

```powershell
npm run generate:voiceover -- --input out/generated-marketing-script.json
```

If Python is not found or the wrong Python environment is selected, specify the executable:

```powershell
npm run generate:voiceover -- --input out/generated-marketing-script.json --python "C:\Path\To\python.exe"
```

The workflow writes the five MP3 files under `public/voiceover/marketing-video` and composition props to `out/generated-marketing-video-props.json`. Whisper loads the model once and transcribes all five scene recordings in one process. Subtitle timestamps are converted to 30 FPS frame ranges.

Render the video with audio and subtitles:

```powershell
npx remotion render src/index.ts MarketingVideo out/marketing-video.mp4 --props=out/generated-marketing-video-props.json --codec=h264 --concurrency=1
```

The CI test suite mocks the Whisper process; it does not download a model or require Python/FFmpeg.

## Docs

Get started with Remotion by reading the [fundamentals page](https://www.remotion.dev/docs/the-fundamentals).

## Help

We provide help on our [Discord server](https://discord.gg/6VzzNDwUwV).

## Issues

Found an issue with Remotion? [File an issue here](https://github.com/remotion-dev/remotion/issues/new).

## License

Note that for some entities a company license is needed. [Read the terms here](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md).
