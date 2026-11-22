import React from "react";
import { Audio, Sequence, staticFile } from "remotion";
import { EARTH_STOPS_ROTATING_DURATION } from "./timeline";

const VOICEOVER_CUES = [
  { file: "01-hook.wav", from: 0 },
  { file: "02-rotation.wav", from: 112 },
  { file: "03-sudden-stop.wav", from: 255 },
  { file: "04-inertia.wav", from: 405 },
  { file: "05-speed.wav", from: 585 },
  { file: "06-ocean.wav", from: 765 },
  { file: "07-day-night.wav", from: 930 },
  { file: "08-ending.wav", from: 1110 },
] as const;

export const EarthStopsRotatingVoiceover: React.FC = () => (
  <>
    {VOICEOVER_CUES.map((cue) => (
      <Sequence
        key={cue.file}
        from={cue.from}
        durationInFrames={EARTH_STOPS_ROTATING_DURATION - cue.from}
      >
        <Audio
          src={staticFile("audio/earth-stops-rotating/" + cue.file)}
          volume={1}
        />
      </Sequence>
    ))}
  </>
);
