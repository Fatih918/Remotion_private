# Selectable TTS providers

Marketing-video batch jobs accept `payload.ttsProvider`:

- `edge` (default): Microsoft Edge TTS through the existing online provider.
- `coqui`: local Coqui TTS through a dedicated Python executable.
- `pocket`: local Pocket TTS through a dedicated Python executable and a compatible Indonesian model config.

The dashboard exposes this choice when creating a job. The selected provider is stored in the job payload, so retries use the same provider. There is no implicit fallback: a missing package, model, reference recording, or runtime error fails the job with an explicit message.

## Python isolation

Keep local TTS dependencies separate from the Whisper environment.

- `COQUI_PYTHON`: Python executable for Coqui; defaults to `python`.
- `POCKET_TTS_PYTHON`: Python executable for Pocket; defaults to `python`.
- `LOCAL_TTS_SCRIPT`: bridge script; defaults to `scripts/local_tts_bridge.py`.
- `COQUI_MODEL`: Coqui model name; defaults to XTTS-v2.
- `COQUI_LANGUAGE`: model language code; defaults to `id`.
- `COQUI_REFERENCE_AUDIO`: local reference WAV for voice cloning.
- `POCKET_TTS_CONFIG`: local YAML config for a compatible Indonesian Pocket checkpoint.
- `POCKET_TTS_REFERENCE_AUDIO`: local reference recording for Pocket voice cloning.

Coqui's default XTTS-v2 model does **not** list Indonesian among its supported languages. Select a Coqui model that explicitly supports Indonesian before using it for Indonesian narration. Pocket's upstream model is not Indonesian; the Pocket option here expects a separately installed community Indonesian checkpoint and its compatible config. These local options are integration adapters, not bundled model weights.

Both local providers emit WAV audio; Edge emits MP3. The batch handler derives each scene's file extension from the selected provider before passing audio to Whisper and Remotion.

## Installation notes

Create separate Python environments and install the backend packages/models according to their upstream instructions. Do not install either backend into the existing Whisper environment. Keep model weights, reference recordings, and voice profiles outside Git.

Use only recordings of your own voice or voices for which you have explicit permission. Check the model and checkpoint license, including commercial-use and attribution terms, before publishing generated videos.

## Current limits

- Local inference is CPU-only in the current worker configuration.
- Coqui and Pocket reference recordings are configured per worker through environment variables; the dashboard does not upload or manage voice profiles yet.
- The worker must be restarted after changing environment variables.
- Provider availability is validated when the job runs, not when it is queued.
- Pocket and Coqui Python processes can be terminated when a job is cancelled. Whisper transcription is also abortable.
- Edge TTS observes cancellation before and after synthesis, but an in-flight online request cannot be interrupted through the current node-edge-tts API.
- Edge TTS remains available as the online option.
