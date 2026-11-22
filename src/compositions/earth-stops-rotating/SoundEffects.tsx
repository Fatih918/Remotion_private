import React from "react";
import { Audio, Sequence, staticFile } from "remotion";
import { SOUND_EFFECT_CUES, toAudioFrames } from "./audioCues";

export const EarthStopsRotatingSoundEffects: React.FC = () => (
  <>
    {SOUND_EFFECT_CUES.map((cue, index) => (
      <Sequence
        key={cue.file + "-" + cue.from + "-" + index}
        from={cue.from}
        durationInFrames={toAudioFrames(cue.durationSeconds)}
      >
        <Audio
          src={staticFile("audio/earth-stops-rotating/" + cue.file)}
          volume={cue.volume}
        />
      </Sequence>
    ))}
  </>
);
