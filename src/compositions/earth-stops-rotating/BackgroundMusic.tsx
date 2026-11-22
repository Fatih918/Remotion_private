import React from "react";
import { Audio, staticFile, useCurrentFrame } from "remotion";
import { EARTH_AUDIO_FILES, getBackgroundMusicVolume } from "./audioCues";

export const EarthStopsRotatingBackgroundMusic: React.FC = () => {
  const frame = useCurrentFrame();

  return (
    <Audio
      src={staticFile(EARTH_AUDIO_FILES.backgroundMusic)}
      volume={getBackgroundMusicVolume(frame)}
    />
  );
};
