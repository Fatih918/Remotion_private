import React from "react";
import { EarthStopsRotatingBackgroundMusic } from "./BackgroundMusic";
import { EarthStopsRotatingSoundEffects } from "./SoundEffects";
import { EarthStopsRotatingVoiceover } from "./Voiceover";

export const EarthStopsRotatingAudio: React.FC = () => (
  <>
    <EarthStopsRotatingBackgroundMusic />
    <EarthStopsRotatingSoundEffects />
    <EarthStopsRotatingVoiceover />
  </>
);
