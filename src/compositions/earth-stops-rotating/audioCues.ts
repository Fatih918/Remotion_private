import { EARTH_STOPS_ROTATING_FPS } from "../EarthStopsRotating";

export const EARTH_AUDIO_FILES = {
  backgroundMusic: "audio/earth-stops-rotating/bgm-ambient-cinematic.wav",
} as const;

export type SoundEffectCue = {
  file: string;
  from: number;
  durationSeconds: number;
  volume: number;
};

export const SOUND_EFFECT_CUES: readonly SoundEffectCue[] = [
  { file: "sfx-impact.wav", from: 0, durationSeconds: 2.2, volume: 0.22 },
  { file: "sfx-rotation-whoosh.wav", from: 112, durationSeconds: 2.6, volume: 0.13 },
  { file: "sfx-impact.wav", from: 255, durationSeconds: 2.2, volume: 0.48 },
  { file: "sfx-heavy-wind.wav", from: 405, durationSeconds: 3, volume: 0.22 },
  { file: "sfx-rising-pulse.wav", from: 585, durationSeconds: 2.5, volume: 0.2 },
  { file: "sfx-ocean-surge.wav", from: 765, durationSeconds: 3.5, volume: 0.3 },
  { file: "sfx-atmospheric-transition.wav", from: 930, durationSeconds: 2.2, volume: 0.16 },
  { file: "sfx-cinematic-outro.wav", from: 1110, durationSeconds: 3.6, volume: 0.2 },
] as const;

export const toAudioFrames = (seconds: number): number =>
  Math.ceil(seconds * EARTH_STOPS_ROTATING_FPS);

const VOICEOVER_RANGES = [
  [0, 68],
  [112, 201],
  [255, 344],
  [405, 530],
  [585, 729],
  [765, 883],
  [930, 1079],
  [1110, 1254],
] as const;

export const getBackgroundMusicVolume = (frame: number): number => {
  const fadeIn = Math.min(1, Math.max(0, frame / 45));
  const fadeOut = Math.min(1, Math.max(0, (1350 - frame) / 75));
  const hasVoiceover = VOICEOVER_RANGES.some(
    ([start, end]) => frame >= start && frame < end,
  );
  const targetVolume = hasVoiceover ? 0.13 : 0.2;

  return targetVolume * fadeIn * fadeOut;
};
