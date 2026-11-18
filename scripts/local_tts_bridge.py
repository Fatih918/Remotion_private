#!/usr/bin/env python3
"""Isolated inference bridge for optional local TTS backends.

Install each backend in its own Python environment. This script imports only the
selected backend so Coqui and Pocket dependencies do not contaminate Whisper.
"""
import argparse
from pathlib import Path


def parse_args():
    parser = argparse.ArgumentParser()
    parser.add_argument("--backend", choices=("coqui", "pocket"), required=True)
    parser.add_argument("--text", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--reference-audio", required=True)
    parser.add_argument("--model", default="")
    parser.add_argument("--language", default="id")
    parser.add_argument("--config", default="")
    return parser.parse_args()


def run_coqui(args):
    from TTS.api import TTS

    model_name = args.model or "tts_models/multilingual/multi-dataset/xtts_v2"
    tts = TTS(model_name=model_name, progress_bar=False).to("cpu")
    kwargs = {
        "text": args.text,
        "speaker_wav": args.reference_audio,
        "file_path": args.output,
        "split_sentences": True,
    }
    if args.language:
        kwargs["language"] = args.language
    tts.tts_to_file(**kwargs)


def run_pocket(args):
    import numpy as np
    from pocket_tts import TTSModel
    from scipy.io.wavfile import write

    if not args.config:
        raise RuntimeError(
            "Pocket TTS Indonesian requires a compatible Indonesian model config. "
            "Set POCKET_TTS_CONFIG to the downloaded community model config."
        )
    model = TTSModel.load_model(config=args.config)
    voice_state = model.get_state_for_audio_prompt(args.reference_audio, truncate=True)
    audio = model.generate_audio(voice_state, args.text)
    samples = audio.detach().cpu().numpy()
    samples = np.squeeze(samples)
    if samples.ndim != 1:
        raise RuntimeError(f"Unexpected Pocket TTS audio shape: {samples.shape}")
    write(args.output, model.sample_rate, samples.astype(np.float32))


def main():
    args = parse_args()
    Path(args.output).parent.mkdir(parents=True, exist_ok=True)
    if not Path(args.reference_audio).is_file():
        raise FileNotFoundError(f"Reference audio does not exist: {args.reference_audio}")
    if args.backend == "coqui":
        run_coqui(args)
    else:
        run_pocket(args)
    output = Path(args.output)
    if not output.is_file() or output.stat().st_size == 0:
        raise RuntimeError("TTS backend completed without creating a non-empty output file.")
    print(f"Generated {output}")


if __name__ == "__main__":
    main()
