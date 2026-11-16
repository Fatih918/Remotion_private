export type SubtitleCue = {
  startFrame: number;
  endFrame: number;
  text: string;
};

export type SubtitleScene = "hook" | "problem" | "solution" | "benefits" | "callToAction";

export type SubtitleTracks = Record<SubtitleScene, SubtitleCue[]>;
