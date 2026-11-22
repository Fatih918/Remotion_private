import React from "react";
import { Audio, Sequence, staticFile } from "remotion";
import { toAudioFrames } from "./audioCues";

const VOICEOVER_CUES = [
  { file: "01-hook.wav", from: 0, durationSeconds: 2.24 },
  { file: "02-rotation.wav", from: 112, durationSeconds: 2.96 },
  { file: "03-sudden-stop.wav", from: 255, durationSeconds: 2.96 },
  { file: "04-inertia.wav", from: 405, durationSeconds: 4.16 },
  { file: "05-speed.wav", from: 585, durationSeconds: 4.8 },
  { file: "06-ocean.wav", from: 765, durationSeconds: 3.92 },
  { file: "07-day-night.wav", from: 930, durationSeconds: 4.96 },
  { file: "08-ending.wav", from: 1110, durationSeconds: 4.8 },
] as const;

export const EarthStopsRotatingVoiceover: React.FC = () => (
  <>
    {VOICEOVER_CUES.map((cue) => (
      <Sequence
        key={cue.file}
        from={cue.from}
        durationInFrames={toAudioFrames(cue.durationSeconds)}
      >
        <Audio
          src={staticFile("audio/earth-stops-rotating/" + cue.file)}
          volume={1}
        />
      </Sequence>
    ))}
  </>
);
