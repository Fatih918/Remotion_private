#!/usr/bin/env python3
"""Transcribe one audio file with local OpenAI Whisper and emit JSON segments."""

import argparse
import json
import sys
from pathlib import Path


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, help="Audio file to transcribe")
    parser.add_argument("--model", default="base", help="Whisper model name (default: base)")
    args = parser.parse_args()

    audio_path = Path(args.input).expanduser().resolve()
    if not audio_path.is_file():
        raise FileNotFoundError(f"Audio file does not exist: {audio_path}")

    try:
        import whisper
    except ImportError as error:
        raise RuntimeError(
            "OpenAI Whisper is not installed in this Python environment. "
            "Install it with: python -m pip install -U openai-whisper"
        ) from error

    model = whisper.load_model(args.model, device="cpu")
    result = model.transcribe(
        str(audio_path),
        language="id",
        task="transcribe",
        fp16=False,
        verbose=False,
    )

    segments = []
    for segment in result.get("segments", []):
        text = str(segment.get("text", "")).strip()
        start = float(segment.get("start", 0))
        end = float(segment.get("end", 0))
        if text and start >= 0 and end > start:
            segments.append({"start": start, "end": end, "text": text})

    # stdout is reserved for machine-readable JSON; diagnostics go to stderr.
    sys.stdout.write(json.dumps({"segments": segments}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as error:
        print(f"Whisper transcription failed: {error}", file=sys.stderr)
        raise SystemExit(1)
