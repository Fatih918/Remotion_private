import React from "react";
import {
  AbsoluteFill,
  Audio,
  Easing,
  interpolate,
  staticFile,
  useCurrentFrame,
} from "remotion";

const FPS = 30;
export const KING_QUEEN_DURATION = 5082;
const BPM = 123.046875;
const BEAT_FRAMES = (FPS * 60) / BPM;
const BAR_FRAMES = BEAT_FRAMES * 4;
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

const WORDS = [
  ["KING", "QUEEN", "CROWN", "THRONE"],
  ["CHOOSE", "YOUR", "FIGHTER", "NOW"],
  ["WHO", "TAKES", "THE", "CROWN"],
  ["ONE", "BEAT", "TWO", "SIDES"],
  ["ROYAL", "BLOOD", "ROYAL", "RHYTHM"],
  ["MAKE", "YOUR", "MOVE", "TONIGHT"],
  ["NO", "RULES", "NO", "MERCY"],
  ["KING", "VS", "QUEEN", "ROUND"],
  ["THE", "FINAL", "CHOICE", "IS YOURS"],
  ["CROWN", "UP", "STAND", "OUT"],
  ["CHOOSE", "YOUR", "FIGHTER", "AGAIN"],
  ["LONG", "LIVE", "THE", "ROYAL"],
] as const;

const getPalette = (bar: number): Palette => PALETTES[Math.floor(bar / 8) % PALETTES.length];

const getPhrase = (bar: number) => WORDS[Math.floor(bar / 2) % WORDS.length];

const beatPulse = (frame: number) => {
  const phase = ((frame - 2 + BEAT_FRAMES) % BEAT_FRAMES) / BEAT_FRAMES;
  return Math.pow(Math.max(0, 1 - phase / 0.72), 3);
};

const TextSlab: React.FC<{
  text: string;
  color: string;
  accent: string;
  frame: number;
  beat: number;
  bar: number;
}> = ({ text, color, accent, frame, beat, bar }) => {
  const localBeat = ((frame - 2 + BEAT_FRAMES) % BEAT_FRAMES) / BEAT_FRAMES;
  const pulse = beatPulse(frame);
  const direction = beat % 2 === 0 ? 1 : -1;
  const enter = interpolate(localBeat, [0, 0.22, 1], [72, 0, -10], {
    ...clamp,
    easing: Easing.out(Easing.back(1.35)),
  });
  const scale = 0.88 + pulse * 0.18;
  const rotate = direction * (1 - localBeat) * (bar % 2 === 0 ? -2.5 : 2.5);

  return (
    <div
      style={{
        position: "absolute",
        left: 90,
        right: 90,
        top: "50%",
        transform: `translateY(calc(-50% + ${enter}px)) scale(${scale}) rotate(${rotate}deg)`,
        transformOrigin: "center",
        textAlign: "center",
        color,
        fontFamily: "Arial Black, Impact, sans-serif",
        fontSize: text.length > 9 ? 142 : text.length > 6 ? 190 : 238,
        fontWeight: 1000,
        letterSpacing: text.length > 8 ? -8 : -12,
        lineHeight: 0.82,
        whiteSpace: "nowrap",
        textShadow: pulse > 0.35 ? `0 0 ${12 + pulse * 36}px ${accent}55` : "none",
        WebkitTextStroke: `${pulse > 0.7 ? 2 : 0}px ${accent}`,
      }}
    >
      {text}
    </div>
  );
};

const KineticBackdrop: React.FC<{
  frame: number;
  palette: Palette;
  bar: number;
  beat: number;
}> = ({ frame, palette, bar, beat }) => {
  const pulse = beatPulse(frame);
  const rotation = frame * (bar % 2 === 0 ? 0.035 : -0.035);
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
          transform: `scaleX(${0.2 + ((frame % BAR_FRAMES) / BAR_FRAMES) * 0.8})`,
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
      {Array.from({ length: 16 }, (_, i) => {
        const active = (i + bar + beat) % 4 === 0;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: 54 + i * 26,
              bottom: 76,
              width: 12,
              height: 12 + (active ? pulse * 46 : (i % 3) * 5),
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

const MicroTypography: React.FC<{
  frame: number;
  palette: Palette;
  bar: number;
  beat: number;
  word: string;
}> = ({ frame, palette, bar, beat, word }) => {
  const pulse = beatPulse(frame);
  const sideWord = beat % 2 === 0 ? "ROYAL" : "RHYTHM";
  const ticker = ["SELECT", "LOCK IN", "FIGHT", "REPEAT"][(beat + bar) % 4];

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
        K&Q / TEXT IN MOTION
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
        {String(Math.floor(frame / FPS)).padStart(3, "0")} : {String(frame % FPS).padStart(2, "0")}
      </div>
      <div
        style={{
          position: "absolute",
          top: 142,
          left: 62,
          color: palette.accent,
          fontFamily: "Arial Black, Arial, sans-serif",
          fontSize: 26,
          fontWeight: 1000,
          letterSpacing: 5,
          transform: `translateX(${(1 - pulse) * (beat % 2 === 0 ? -18 : 18)}px)`,
        }}
      >
        {sideWord}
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
        {ticker} / 0{(bar % 8) + 1}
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
        {word} — CHOOSE YOUR FIGHTER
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
        }}
      >
        123 BPM
      </div>
    </>
  );
};

export const KingQueenMusicVideo: React.FC = () => {
  const frame = useCurrentFrame();
  const beatPosition = Math.max(0, (frame - 2) / BEAT_FRAMES);
  const beat = Math.floor(beatPosition) % 4;
  const bar = Math.floor(beatPosition / 4);
  const localBeat = beatPosition - Math.floor(beatPosition);
  const phrase = getPhrase(bar);
  const word = phrase[beat] ?? "KING";
  const palette = getPalette(bar);
  const pulse = beatPulse(frame);
  const flashOpacity = interpolate(pulse, [0.55, 1], [0, 0.18], clamp);
  const cut = Math.floor(frame / (BEAT_FRAMES / 2));
  const cutWord = WORDS[Math.floor(cut / 8) % WORDS.length][Math.floor(cut / 2) % 4];
  const transitionScale = interpolate(localBeat, [0, 0.12, 1], [0.97, 1.015, 1], {
    ...clamp,
    easing: Easing.out(Easing.cubic),
  });

  return (
    <AbsoluteFill style={{ backgroundColor: palette.background, overflow: "hidden" }}>
      <Audio src={staticFile("audio/king-and-queen.mp3")} volume={1} />
      <KineticBackdrop frame={frame} palette={palette} bar={bar} beat={beat} />
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundColor: palette.accent,
          opacity: flashOpacity,
          mixBlendMode: "screen",
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          transform: `scale(${transitionScale})`,
          transformOrigin: "center",
        }}
      >
        <TextSlab
          text={word}
          color={palette.foreground}
          accent={palette.accent}
          frame={frame}
          beat={beat}
          bar={bar}
        />
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: "50%",
            height: 2,
            background: palette.accent,
            opacity: 0.4 + pulse * 0.6,
            transform: `translateY(${-170 + pulse * 340}px) scaleX(${0.25 + pulse * 0.75})`,
          }}
        />
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            transform: `translate(-50%, -50%) rotate(${(beat % 2 === 0 ? -1 : 1) * (1 - localBeat) * 12}deg)`,
            color: palette.accent,
            fontFamily: "Arial Black, Arial, sans-serif",
            fontSize: 34,
            fontWeight: 1000,
            letterSpacing: 8,
            opacity: 0.65,
          }}
        >
          {cutWord}
        </div>
      </div>
      <MicroTypography frame={frame} palette={palette} bar={bar} beat={beat} word={word} />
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
