#!/usr/bin/env python3
"""Transcribe multiple audio files with a local Whisper implementation."""

import argparse
import json
import sys
from pathlib import Path


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, nargs="+", help="Audio files to transcribe")
    parser.add_argument("--model", default="base", help="Whisper model name (default: base)")
    args = parser.parse_args()

    audio_paths = [Path(value).expanduser().resolve() for value in args.input]
    for audio_path in audio_paths:
        if not audio_path.is_file():
            raise FileNotFoundError(f"Audio file does not exist: {audio_path}")

    faster_whisper = None
    openai_whisper = None
    try:
        import faster_whisper as faster_whisper_module
        faster_whisper = faster_whisper_module
    except ImportError:
        try:
            import whisper as openai_whisper_module
            openai_whisper = openai_whisper_module
        except ImportError as error:
            raise RuntimeError(
                "No supported Whisper package is installed in this Python environment. "
                "Install faster-whisper with 'python -m pip install -U faster-whisper' "
                "or OpenAI Whisper with 'python -m pip install -U openai-whisper'."
            ) from error

    results = []
    if faster_whisper is not None:
        # int8 CPU inference keeps memory usage lower on machines without a CUDA GPU.
        model = faster_whisper.WhisperModel(
            args.model,
            device="cpu",
            compute_type="int8",
        )
        for audio_path in audio_paths:
            segments, _info = model.transcribe(
                str(audio_path),
                language="id",
                task="transcribe",
                beam_size=5,
                vad_filter=False,
            )
            results.append({
                "segments": [
                    {
                        "start": float(segment.start),
                        "end": float(segment.end),
                        "text": str(segment.text).strip(),
                    }
                    for segment in segments
                    if str(segment.text).strip() and float(segment.end) > float(segment.start)
                ]
            })
    else:
        # Load OpenAI Whisper once and reuse it for all five scene recordings.
        model = openai_whisper.load_model(args.model, device="cpu")
        for audio_path in audio_paths:
            transcription = model.transcribe(
                str(audio_path),
                language="id",
                task="transcribe",
                fp16=False,
                verbose=False,
            )
            segments = []
            for segment in transcription.get("segments", []):
                text = str(segment.get("text", "")).strip()
                start = float(segment.get("start", 0))
                end = float(segment.get("end", 0))
                if text and start >= 0 and end > start:
                    segments.append({"start": start, "end": end, "text": text})
            results.append({"segments": segments})

    # stdout is reserved for machine-readable JSON; diagnostics go to stderr.
    sys.stdout.write(json.dumps({"results": results}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as error:
        print(f"Whisper transcription failed: {error}", file=sys.stderr)
        raise SystemExit(1)
