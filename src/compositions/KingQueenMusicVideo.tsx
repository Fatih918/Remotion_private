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

const getPalette = (cueIndex: number): Palette =>
  PALETTES[Math.floor(Math.max(0, cueIndex) / 4) % PALETTES.length];

const beatPulse = (frame: number) => {
  const phase = ((frame - 2 + BEAT_FRAMES) % BEAT_FRAMES) / BEAT_FRAMES;
  return Math.pow(Math.max(0, 1 - phase / 0.72), 3);
};

type LyricTransition =
  | "slide-up"
  | "scale-pop"
  | "mask-wipe"
  | "slide-side"
  | "rotate-in"
  | "tracking"
  | "glitch";

const TRANSITIONS: readonly LyricTransition[] = [
  "slide-up",
  "mask-wipe",
  "scale-pop",
  "slide-side",
  "rotate-in",
  "tracking",
  "glitch",
];

const LyricText: React.FC<{
  text: string;
  cueIndex: number;
  frame: number;
  cueStartFrame: number;
  palette: Palette;
}> = ({ text, cueIndex, frame, cueStartFrame, palette }) => {
  const elapsed = Math.max(0, frame - cueStartFrame);
  const progress = interpolate(elapsed, [0, 15], [0, 1], {
    ...clamp,
    easing: Easing.out(Easing.cubic),
  });
  const transition = TRANSITIONS[cueIndex % TRANSITIONS.length];
  const direction = cueIndex % 2 === 0 ? 1 : -1;
  const glitch = elapsed < 7 ? 1 - elapsed / 7 : 0;
  const fontSize = Math.max(58, Math.min(112, 1500 / Math.max(13, text.length)));

  let transform = "translate3d(0, 0, 0)";
  let clipPath = "inset(0 0 0 0)";
  const opacity = progress;
  let letterSpacing = "-0.045em";
  let filter = "none";

  switch (transition) {
    case "slide-up":
      transform = `translate3d(0, ${(1 - progress) * 105}px, 0)`;
      break;
    case "scale-pop":
      transform = `scale(${0.72 + progress * 0.28})`;
      filter = `blur(${(1 - progress) * 9}px)`;
      break;
    case "mask-wipe":
      clipPath = `inset(0 ${(1 - progress) * 100}% 0 0)`;
      transform = `translate3d(${(1 - progress) * direction * 24}px, 0, 0)`;
      break;
    case "slide-side":
      transform = `translate3d(${(1 - progress) * direction * 190}px, 0, 0)`;
      break;
    case "rotate-in":
      transform = `perspective(900px) rotateX(${(1 - progress) * -24}deg) rotateZ(${(1 - progress) * direction * 5}deg) scale(${0.94 + progress * 0.06})`;
      break;
    case "tracking":
      letterSpacing = `${(1 - progress) * 0.24 - 0.045}em`;
      transform = `scale(${0.96 + progress * 0.04})`;
      break;
    case "glitch":
      transform = `translate3d(${Math.sin(elapsed * 2.4) * 12 * glitch}px, ${Math.cos(elapsed * 1.7) * 5 * glitch}px, 0)`;
      filter = `blur(${glitch * 1.5}px)`;
      break;
  }

  return (
    <div
      style={{
        position: "absolute",
        left: 150,
        right: 150,
        top: "50%",
        transform: `translateY(-50%) ${transform}`,
        clipPath,
        opacity,
        filter,
        textAlign: "center",
        color: palette.foreground,
        fontFamily: "Arial Black, Impact, sans-serif",
        fontSize,
        fontWeight: 1000,
        letterSpacing,
        lineHeight: 1.04,
        whiteSpace: "normal",
        overflowWrap: "anywhere",
        textShadow: `0 8px 0 ${palette.accent}22`,
        WebkitTextStroke: "0.5px currentColor",
      }}
    >
      {text}
    </div>
  );
};

const KineticBackdrop: React.FC<{
  frame: number;
  palette: Palette;
  beat: number;
  cueIndex: number;
}> = ({ frame, palette, beat, cueIndex }) => {
  const pulse = beatPulse(frame);
  const rotation = frame * (cueIndex % 2 === 0 ? 0.035 : -0.035);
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
        const active = (index + beat + cueIndex) % 4 === 0;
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
  cueIndex: number;
}> = ({ frame, palette, cueIndex }) => {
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
        KING & QUEEN / LYRIC EDIT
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
        LYRIC {String(cueIndex + 1).padStart(2, "0")}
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
        CHOOSE YOUR FIGHTER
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
        TEXT IN MOTION / {String(cueIndex + 1).padStart(2, "0")} OF {KING_QUEEN_LYRICS.length}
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
  const timeSeconds = frame / FPS;
  let cueIndex = -1;

  for (let index = 0; index < KING_QUEEN_LYRICS.length; index += 1) {
    if (timeSeconds >= KING_QUEEN_LYRICS[index].start) {
      cueIndex = index;
    } else {
      break;
    }
  }

  const beat = Math.floor(Math.max(0, (frame - 2) / BEAT_FRAMES)) % 4;
  const safeCueIndex = Math.max(0, cueIndex);
  const palette = getPalette(safeCueIndex);
  const pulse = beatPulse(frame);
  const flashOpacity = interpolate(pulse, [0.55, 1], [0, 0.18], clamp);
  const cue = cueIndex >= 0 ? KING_QUEEN_LYRICS[cueIndex] : null;
  const cueStartFrame = cue ? Math.ceil(cue.start * FPS) : 0;

  return (
    <AbsoluteFill style={{ backgroundColor: palette.background, overflow: "hidden" }}>
      <Audio src={staticFile("audio/king-and-queen.mp3")} volume={1} />
      <KineticBackdrop frame={frame} palette={palette} beat={beat} cueIndex={safeCueIndex} />
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundColor: palette.accent,
          opacity: flashOpacity,
          mixBlendMode: "screen",
        }}
      />
      {cue ? (
        <LyricText
          text={cue.text}
          cueIndex={cueIndex}
          frame={frame}
          cueStartFrame={cueStartFrame}
          palette={palette}
        />
      ) : null}
      <OverlayTypography frame={frame} palette={palette} cueIndex={safeCueIndex} />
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
