#!/usr/bin/env python3
"""Generate original, royalty-free procedural audio for EarthStopsRotating.

Uses only the Python standard library. Run from any directory:
    py -3.11 scripts/generate-earth-stops-rotating-audio.py
"""
from __future__ import annotations

import math
import random
import struct
import wave
from pathlib import Path

SAMPLE_RATE = 22_050
OUTPUT_DIR = Path(__file__).resolve().parents[1] / "public" / "audio" / "earth-stops-rotating"


def envelope(position: float, duration: float, attack: float, release: float) -> float:
    attack_gain = min(1.0, position / max(attack, 0.001))
    release_gain = min(1.0, (duration - position) / max(release, 0.001))
    return max(0.0, min(attack_gain, release_gain))


def write_wav(name: str, samples: list[float]) -> None:
    peak = max((abs(sample) for sample in samples), default=0.0)
    gain = min(1.0, 0.88 / peak) if peak else 1.0
    output = OUTPUT_DIR / name
    with wave.open(str(output), "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(SAMPLE_RATE)
        wav.writeframes(b"".join(
            struct.pack("<h", int(max(-1.0, min(1.0, sample * gain)) * 32767))
            for sample in samples
        ))
    print(f"Generated {output.name}")


def make_bgm() -> None:
    duration = 45.0
    samples: list[float] = []
    for index in range(int(SAMPLE_RATE * duration)):
        t = index / SAMPLE_RATE
        fade_in = min(1.0, t / 2.0)
        fade_out = min(1.0, (duration - t) / 2.5)
        movement = 0.72 + 0.12 * math.sin(2 * math.pi * 0.035 * t)
        low = math.sin(2 * math.pi * 55.0 * t)
        mid = math.sin(2 * math.pi * 82.41 * t + 0.18 * math.sin(t * 0.4))
        fifth = math.sin(2 * math.pi * 110.0 * t)
        high = math.sin(2 * math.pi * 164.81 * t + 0.25 * math.sin(t * 0.22))
        pulse = 0.5 + 0.5 * math.sin(2 * math.pi * 0.16 * t)
        sample = (0.22 * low + 0.15 * mid + 0.12 * fifth + 0.08 * high) * movement
        sample += 0.035 * pulse * math.sin(2 * math.pi * 220.0 * t)
        samples.append(sample * 0.34 * fade_in * fade_out)
    write_wav("bgm-ambient-cinematic.wav", samples)


def make_impact() -> None:
    duration = 2.2
    rng = random.Random(101)
    samples: list[float] = []
    for index in range(int(SAMPLE_RATE * duration)):
        t = index / SAMPLE_RATE
        decay = math.exp(-t * 3.2)
        pitch = 72.0 - 28.0 * min(1.0, t / 0.55)
        boom = math.sin(2 * math.pi * pitch * t) * decay
        sub = math.sin(2 * math.pi * 38.0 * t) * math.exp(-t * 2.0)
        noise = rng.uniform(-1.0, 1.0) * math.exp(-t * 8.0)
        samples.append((0.58 * boom + 0.35 * sub + 0.07 * noise) * envelope(t, duration, 0.002, 0.12))
    write_wav("sfx-impact.wav", samples)


def make_rotation() -> None:
    duration = 2.6
    rng = random.Random(202)
    samples: list[float] = []
    lowpass = 0.0
    for index in range(int(SAMPLE_RATE * duration)):
        t = index / SAMPLE_RATE
        noise = rng.uniform(-1.0, 1.0)
        lowpass += 0.035 * (noise - lowpass)
        swell = math.sin(math.pi * t / duration) ** 1.4
        tone = math.sin(2 * math.pi * (92.0 + 8.0 * math.sin(t * 2.0)) * t)
        samples.append((0.72 * lowpass + 0.28 * tone) * swell * 0.55)
    write_wav("sfx-rotation-whoosh.wav", samples)


def make_wind() -> None:
    duration = 3.0
    rng = random.Random(303)
    samples: list[float] = []
    lowpass = 0.0
    for index in range(int(SAMPLE_RATE * duration)):
        t = index / SAMPLE_RATE
        noise = rng.uniform(-1.0, 1.0)
        lowpass += 0.018 * (noise - lowpass)
        swell = 0.35 + 0.65 * math.sin(math.pi * t / duration)
        airy = noise - lowpass
        samples.append((0.68 * lowpass + 0.32 * airy) * swell * 0.48)
    write_wav("sfx-heavy-wind.wav", samples)


def make_rising_pulse() -> None:
    duration = 2.5
    samples: list[float] = []
    for index in range(int(SAMPLE_RATE * duration)):
        t = index / SAMPLE_RATE
        progress = t / duration
        phase = 2 * math.pi * (75.0 * t + 75.0 * t * t / (2 * duration))
        pulse = 0.55 + 0.45 * math.sin(2 * math.pi * (1.2 + progress * 1.8) * t)
        samples.append(math.sin(phase) * pulse * envelope(t, duration, 0.35, 0.3) * 0.5)
    write_wav("sfx-rising-pulse.wav", samples)


def make_ocean() -> None:
    duration = 3.5
    rng = random.Random(404)
    samples: list[float] = []
    lowpass = 0.0
    slower = 0.0
    for index in range(int(SAMPLE_RATE * duration)):
        t = index / SAMPLE_RATE
        noise = rng.uniform(-1.0, 1.0)
        lowpass += 0.025 * (noise - lowpass)
        slower += 0.004 * (lowpass - slower)
        swell = 0.42 + 0.58 * (0.5 + 0.5 * math.sin(2 * math.pi * 0.42 * t - 0.7))
        samples.append((0.78 * lowpass + 0.22 * slower) * swell * envelope(t, duration, 0.25, 0.45) * 0.75)
    write_wav("sfx-ocean-surge.wav", samples)


def make_transition() -> None:
    duration = 2.2
    rng = random.Random(505)
    samples: list[float] = []
    lowpass = 0.0
    for index in range(int(SAMPLE_RATE * duration)):
        t = index / SAMPLE_RATE
        noise = rng.uniform(-1.0, 1.0)
        lowpass += 0.07 * (noise - lowpass)
        sweep = math.sin(2 * math.pi * (330.0 + 280.0 * t) * t)
        samples.append((0.72 * (noise - lowpass) + 0.28 * sweep) * envelope(t, duration, 0.2, 0.55) * 0.34)
    write_wav("sfx-atmospheric-transition.wav", samples)


def make_outro() -> None:
    duration = 3.6
    samples: list[float] = []
    for index in range(int(SAMPLE_RATE * duration)):
        t = index / SAMPLE_RATE
        chord = (
            0.46 * math.sin(2 * math.pi * 110.0 * t)
            + 0.34 * math.sin(2 * math.pi * 164.81 * t)
            + 0.20 * math.sin(2 * math.pi * 220.0 * t)
        )
        samples.append(chord * envelope(t, duration, 0.5, 1.1) * 0.34)
    write_wav("sfx-cinematic-outro.wav", samples)


def main() -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    make_bgm()
    make_impact()
    make_rotation()
    make_wind()
    make_rising_pulse()
    make_ocean()
    make_transition()
    make_outro()
    print(f"Done. Generated 8 original WAV assets in: {OUTPUT_DIR}")


if __name__ == "__main__":
    main()
