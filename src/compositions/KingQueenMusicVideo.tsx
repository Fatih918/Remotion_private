import React from "react";
import {
  AbsoluteFill,
  Audio,
  Easing,
  interpolate,
  staticFile,
  useCurrentFrame,
} from "remotion";
import { KING_QUEEN_LYRICS } from "./king-queen-lyrics";

const FPS = 30;
export const KING_QUEEN_DURATION = 5082;
const BPM = 123.046875;
const BEAT_FRAMES = (FPS * 60) / BPM;
const FINAL_WORD_SEQUENCE_SECONDS = 2.6;
const clamp = {
  extrapolateLeft: "clamp" as const,
  extrapolateRight: "clamp" as const,
};

type Palette = {
  background: string;
  foreground: string;
  accent: string;
  secondary: string;
};

const PALETTES: Palette[] = [
  { background: "#F1EEE7", foreground: "#171717", accent: "#E64B4F", secondary: "#C9BBA6" },
  { background: "#111116", foreground: "#F7F4ED", accent: "#F05258", secondary: "#77717C" },
  { background: "#E64B4F", foreground: "#FFF5EA", accent: "#171717", secondary: "#F5A09A" },
  { background: "#E8E3DB", foreground: "#171717", accent: "#A43B42", secondary: "#B7AFA4" },
  { background: "#17151D", foreground: "#F5F0E8", accent: "#C5A0D8", secondary: "#65566F" },
  { background: "#D9D5CE", foreground: "#151515", accent: "#E64B4F", secondary: "#A49C91" },
];

const getPalette = (lineIndex: number): Palette =>
  PALETTES[Math.floor(Math.max(0, lineIndex) / 4) % PALETTES.length];

const beatPulse = (frame: number) => {
  const phase = ((frame - 2 + BEAT_FRAMES) % BEAT_FRAMES) / BEAT_FRAMES;
  return Math.pow(Math.max(0, 1 - phase / 0.72), 3);
};

type WordCue = {
  text: string;
  startFrame: number;
  endFrame: number;
  wordIndex: number;
  lineIndex: number;
  isEmphasis: boolean;
};

const EMPHASIS_WORDS = new Set([
  "lover",
  "fighter",
  "designer",
  "butterfly",
  "tiger",
  "queen",
  "queens",
  "sword",
  "throne",
  "champagne",
  "royalty",
  "fire",
  "stronger",
]);

const countSyllables = (token: string): number => {
  const word = token.toLowerCase().replace(/[^a-z]/g, "");
  if (!word) return 1;
  const groups = word.match(/[aeiouy]+/g);
  let count = groups?.length ?? 1;
  if (word.length > 3 && word.endsWith("e") && !word.endsWith("le")) count -= 1;
  return Math.max(1, count);
};

const buildWordCues = (): WordCue[] => {
  const cues: WordCue[] = [];

  KING_QUEEN_LYRICS.forEach((line, lineIndex) => {
    const tokens = line.text.trim().split(/\s+/);
    const lineStartFrame = Math.ceil(line.start * FPS);
    const nextLine = KING_QUEEN_LYRICS[lineIndex + 1];
    const lineEndFrame = nextLine
      ? Math.ceil(nextLine.start * FPS)
      : lineStartFrame + Math.round(FINAL_WORD_SEQUENCE_SECONDS * FPS);
    const availableFrames = Math.max(tokens.length, lineEndFrame - lineStartFrame);
    const weights = tokens.map(countSyllables);
    const totalWeight = weights.reduce((total, weight) => total + weight, 0);
    let elapsedWeight = 0;

    tokens.forEach((token, tokenIndex) => {
      const startFrame =
        lineStartFrame + Math.round((availableFrames * elapsedWeight) / totalWeight);
      elapsedWeight += weights[tokenIndex];
      const endFrame =
        lineStartFrame + Math.round((availableFrames * elapsedWeight) / totalWeight);
      const cleanWord = token.toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, "");

      cues.push({
        text: token,
        startFrame,
        endFrame: Math.max(startFrame + 1, endFrame),
        wordIndex: cues.length,
        lineIndex,
        isEmphasis: EMPHASIS_WORDS.has(cleanWord),
      });
    });
  });

  return cues;
};

const WORD_CUES = buildWordCues();

const getWordCueAtFrame = (frame: number): WordCue | null => {
  let low = 0;
  let high = WORD_CUES.length - 1;
  let match: WordCue | null = null;

  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const cue = WORD_CUES[middle];

    if (frame < cue.startFrame) {
      high = middle - 1;
    } else if (frame >= cue.endFrame) {
      low = middle + 1;
    } else {
      match = cue;
      break;
    }
  }

  return match;
};

type WordTransition =
  | "slide-up"
  | "scale-pop"
  | "mask-wipe"
  | "slide-side"
  | "rotate-in"
  | "tracking"
  | "glitch";

const TRANSITIONS: readonly WordTransition[] = [
  "slide-up",
  "mask-wipe",
  "scale-pop",
  "slide-side",
  "rotate-in",
  "tracking",
  "glitch",
];

const WordText: React.FC<{
  cue: WordCue;
  frame: number;
  palette: Palette;
}> = ({ cue, frame, palette }) => {
  const elapsed = Math.max(0, frame - cue.startFrame);
  const duration = Math.max(1, cue.endFrame - cue.startFrame);
  const enterFrames = Math.min(7, Math.max(3, Math.floor(duration * 0.55)));
  const enterProgress = interpolate(elapsed, [0, enterFrames], [0, 1], {
    ...clamp,
    easing: Easing.out(Easing.cubic),
  });
  const exitProgress = interpolate(
    elapsed,
    [Math.max(0, duration - 3), duration],
    [1, 0],
    clamp,
  );
  const progress = enterProgress;
  const transition = TRANSITIONS[cue.wordIndex % TRANSITIONS.length];
  const direction = cue.wordIndex % 2 === 0 ? 1 : -1;
  const glitch = elapsed < 5 ? 1 - elapsed / 5 : 0;
  const fontSize = Math.max(92, Math.min(238, 1750 / Math.max(4, cue.text.length)));

  let transform = "translate3d(0, 0, 0)";
  let clipPath = "inset(0 0 0 0)";
  let letterSpacing = "-0.055em";
  let filter = "none";

  switch (transition) {
    case "slide-up":
      transform = `translate3d(0, ${(1 - progress) * 125}px, 0) scale(${0.92 + progress * 0.08})`;
      break;
    case "scale-pop":
      transform = `scale(${0.55 + progress * 0.45})`;
      filter = `blur(${(1 - progress) * 14}px)`;
      break;
    case "mask-wipe":
      clipPath = `inset(0 ${(1 - progress) * 100}% 0 0)`;
      transform = `translate3d(${(1 - progress) * direction * 42}px, 0, 0)`;
      break;
    case "slide-side":
      transform = `translate3d(${(1 - progress) * direction * 260}px, 0, 0) skewX(${(1 - progress) * direction * -12}deg)`;
      break;
    case "rotate-in":
      transform = `perspective(900px) rotateX(${(1 - progress) * -48}deg) rotateZ(${(1 - progress) * direction * 12}deg) scale(${0.82 + progress * 0.18})`;
      break;
    case "tracking":
      letterSpacing = `${(1 - progress) * 0.34 - 0.055}em`;
      transform = `scale(${0.88 + progress * 0.12})`;
      break;
    case "glitch":
      transform = `translate3d(${Math.sin(elapsed * 3.1) * 18 * glitch}px, ${Math.cos(elapsed * 2.2) * 8 * glitch}px, 0) skewX(${Math.sin(elapsed * 4) * 8 * glitch}deg)`;
      filter = `blur(${glitch * 2}px)`;
      break;
  }

  return (
    <div
      style={{
        position: "absolute",
        left: 100,
        right: 100,
        top: "50%",
        transform: `translateY(-50%) ${transform}`,
        clipPath,
        opacity: enterProgress * exitProgress,
        filter,
        textAlign: "center",
        color: cue.isEmphasis ? palette.accent : palette.foreground,
        fontFamily: "Arial Black, Impact, sans-serif",
        fontSize,
        fontWeight: 1000,
        letterSpacing,
        lineHeight: 1,
        whiteSpace: "nowrap",
        textShadow: `0 10px 0 ${palette.accent}24`,
        WebkitTextStroke: "1px currentColor",
      }}
    >
      {cue.text}
    </div>
  );
};

const ContinuityShape: React.FC<{
  frame: number;
  palette: Palette;
  wordIndex: number;
}> = ({ frame, palette, wordIndex }) => {
  // One persistent accent object carries visual continuity between word cues.
  // Its geometry reacts to the measured song beat; it is never remounted.
  const pulse = beatPulse(frame);
  const beatPhase = ((frame - 2) % BEAT_FRAMES + BEAT_FRAMES) % BEAT_FRAMES / BEAT_FRAMES;
  const width = 220 + pulse * 250 + (wordIndex % 3) * 34;
  const height = 8 + pulse * 5;
  const rotation = Math.sin(beatPhase * Math.PI * 2) * 5;
  const travel = Math.sin((frame / FPS) * 0.7) * 26;

  return (
    <div
      aria-hidden
      style={{
        position: "absolute",
        left: "50%",
        top: "50%",
        width,
        height,
        borderRadius: 999,
        backgroundColor: palette.accent,
        opacity: 0.72,
        transform: `translate(-50%, 168px) translateX(${travel}px) rotate(${rotation}deg) scaleX(${0.72 + pulse * 0.5})`,
        transformOrigin: "center",
        pointerEvents: "none",
      }}
    />
  );
};

const KineticBackdrop: React.FC<{
  frame: number;
  palette: Palette;
  beat: number;
  lineIndex: number;
}> = ({ frame, palette, beat, lineIndex }) => {
  const pulse = beatPulse(frame);
  const rotation = frame * (lineIndex % 2 === 0 ? 0.035 : -0.035);
  const size = 480 + pulse * 150;
  const slashOffset = ((frame * 17) % 2400) - 240;

  return (
    <>
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: `linear-gradient(${rotation}deg, transparent 0 49.8%, ${palette.secondary}35 50%, transparent 50.2%), linear-gradient(90deg, ${palette.secondary}22 1px, transparent 1px), linear-gradient(${palette.secondary}22 1px, transparent 1px)`,
          backgroundSize: "100% 100%, 80px 80px, 80px 80px",
          backgroundPosition: "center, center, center",
          opacity: 0.55,
        }}
      />
      <div
        style={{
          position: "absolute",
          width: size,
          height: size,
          border: `${2 + pulse * 3}px solid ${palette.accent}`,
          borderRadius: "50%",
          left: "50%",
          top: "50%",
          transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
          opacity: 0.12 + pulse * 0.2,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: slashOffset,
          top: -180,
          width: 90,
          height: 1450,
          background: palette.accent,
          opacity: 0.08 + pulse * 0.1,
          transform: "rotate(24deg)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 54,
          right: 54,
          top: 105,
          height: 3,
          background: palette.accent,
          transform: `scaleX(${0.2 + ((frame % BEAT_FRAMES) / BEAT_FRAMES) * 0.8})`,
          transformOrigin: "left",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 54,
          right: 54,
          bottom: 116,
          height: 1,
          background: palette.foreground,
          opacity: 0.28,
        }}
      />
      {Array.from({ length: 24 }, (_, index) => {
        const active = (index + beat + lineIndex) % 4 === 0;
        return (
          <div
            key={index}
            style={{
              position: "absolute",
              left: 54 + index * 34,
              bottom: 76,
              width: 16,
              height: 10 + (active ? pulse * 48 : (index % 3) * 5),
              background: active ? palette.accent : palette.foreground,
              opacity: active ? 0.95 : 0.22,
              transform: `scaleY(${1 + pulse * (active ? 1.4 : 0.2)})`,
              transformOrigin: "bottom",
            }}
          />
        );
      })}
    </>
  );
};

const OverlayTypography: React.FC<{
  frame: number;
  palette: Palette;
  wordIndex: number;
  lineIndex: number;
}> = ({ frame, palette, wordIndex, lineIndex }) => {
  const pulse = beatPulse(frame);
  const seconds = Math.floor(frame / FPS);
  const minutesLabel = String(Math.floor(seconds / 60)).padStart(2, "0");
  const secondsLabel = String(seconds % 60).padStart(2, "0");

  return (
    <>
      <div
        style={{
          position: "absolute",
          top: 38,
          left: 54,
          color: palette.foreground,
          fontFamily: "Arial, sans-serif",
          fontSize: 18,
          fontWeight: 900,
          letterSpacing: 5,
        }}
      >
        KING & QUEEN / WORD EDIT
      </div>
      <div
        style={{
          position: "absolute",
          top: 38,
          right: 54,
          color: palette.foreground,
          fontFamily: "Arial, sans-serif",
          fontSize: 16,
          fontWeight: 800,
          letterSpacing: 4,
        }}
      >
        {minutesLabel}:{secondsLabel} / 123 BPM
      </div>
      <div
        style={{
          position: "absolute",
          top: 142,
          left: 62,
          color: palette.accent,
          fontFamily: "Arial Black, Arial, sans-serif",
          fontSize: 25,
          fontWeight: 1000,
          letterSpacing: 5,
        }}
      >
        WORD {String(wordIndex + 1).padStart(3, "0")}
      </div>
      <div
        style={{
          position: "absolute",
          top: 142,
          right: 62,
          color: palette.foreground,
          fontFamily: "Arial, sans-serif",
          fontSize: 17,
          fontWeight: 800,
          letterSpacing: 4,
        }}
      >
        LINE {String(lineIndex + 1).padStart(2, "0")} / {KING_QUEEN_LYRICS.length}
      </div>
      <div
        style={{
          position: "absolute",
          bottom: 38,
          left: 54,
          color: palette.foreground,
          fontFamily: "Arial, sans-serif",
          fontSize: 15,
          fontWeight: 800,
          letterSpacing: 3,
        }}
      >
        ONE WORD AT A TIME / {String(wordIndex + 1).padStart(3, "0")} OF {WORD_CUES.length}
      </div>
      <div
        style={{
          position: "absolute",
          bottom: 38,
          right: 54,
          color: palette.accent,
          fontFamily: "Arial Black, Arial, sans-serif",
          fontSize: 22,
          fontWeight: 1000,
          letterSpacing: 4,
          opacity: 0.8 + pulse * 0.2,
        }}
      >
        K&Q
      </div>
    </>
  );
};

export const KingQueenMusicVideo: React.FC = () => {
  const frame = useCurrentFrame();
  const cue = getWordCueAtFrame(frame);
  const safeLineIndex = cue?.lineIndex ?? 0;
  const safeWordIndex = cue?.wordIndex ?? 0;
  const palette = getPalette(safeLineIndex);
  const beat = Math.floor(Math.max(0, (frame - 2) / BEAT_FRAMES)) % 4;
  const pulse = beatPulse(frame);
  const flashOpacity = interpolate(pulse, [0.55, 1], [0, 0.18], clamp);

  return (
    <AbsoluteFill style={{ backgroundColor: palette.background, overflow: "hidden" }}>
      <Audio src={staticFile("audio/king-and-queen.mp3")} volume={1} />
      <KineticBackdrop
        frame={frame}
        palette={palette}
        beat={beat}
        lineIndex={safeLineIndex}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundColor: palette.accent,
          opacity: flashOpacity,
          mixBlendMode: "screen",
        }}
      />
      <ContinuityShape frame={frame} palette={palette} wordIndex={safeWordIndex} />
      {cue ? <WordText cue={cue} frame={frame} palette={palette} /> : null}
      <OverlayTypography
        frame={frame}
        palette={palette}
        wordIndex={safeWordIndex}
        lineIndex={safeLineIndex}
      />
      <div
        style={{
          position: "absolute",
          inset: 18,
          border: `1px solid ${palette.foreground}44`,
          pointerEvents: "none",
        }}
      />
    </AbsoluteFill>
  );
};
