# Template and Preset Manager

Presets are validated, local JSON records describing a Remotion composition, output dimensions/FPS, render codec/concurrency, and visual defaults.

## Storage

The file-backed repository stores one JSON record per preset. Create operations use exclusive hard-link creation to avoid overwriting an existing preset; updates write a temporary file and atomically rename it.

## Scope

This module manages preset definitions only. It does not dynamically register Remotion compositions, change the composition's FPS/dimensions at runtime, or launch renders. The render workflow must explicitly load a preset and pass its validated values to Remotion CLI. Concurrency is capped at four, with a default of one for local machines with limited RAM.
