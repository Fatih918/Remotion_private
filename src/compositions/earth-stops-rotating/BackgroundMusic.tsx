import React from "react";
import { Audio, staticFile } from "remotion";
import { EARTH_AUDIO_FILES, getBackgroundMusicVolume } from "./audioCues";

export const EarthStopsRotatingBackgroundMusic: React.FC = () => (
  <Audio
    src={staticFile(EARTH_AUDIO_FILES.backgroundMusic)}
    volume={getBackgroundMusicVolume}
  />
);
