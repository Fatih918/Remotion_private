import React from "react";
import {
  AbsoluteFill,
  Audio,
  Easing,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
} from "remotion";

const FPS = 30;
export const KING_QUEEN_DURATION = 5082;
const BEAT_FRAMES = (FPS * 60) / 123;
const clamp = {
  extrapolateLeft: "clamp" as const,
  extrapolateRight: "clamp" as const,
};

type Chapter = {
  start: number;
  end: number;
  title: string;
  eyebrow: string;
  theme: "paper" | "dark" | "red";
};

const CHAPTERS: Chapter[] = [
  { start: 0, end: 300, title: "TWO CROWNS.\nONE CHOICE.", eyebrow: "A ROYAL SHOWDOWN", theme: "paper" },
  { start: 300, end: 840, title: "CHOOSE\nYOUR FIGHTER", eyebrow: "THE MATCHUP BEGINS", theme: "dark" },
  { start: 840, end: 1410, title: "THE KING", eyebrow: "01 / THE CROWNED ONE", theme: "red" },
  { start: 1410, end: 1980, title: "THE QUEEN", eyebrow: "02 / THE ROYAL ACE", theme: "paper" },
  { start: 1980, end: 2550, title: "KING  VS  QUEEN", eyebrow: "NO RULES. JUST RHYTHM.", theme: "dark" },
  { start: 2550, end: 3300, title: "TWO SIDES.\nONE BEAT.", eyebrow: "THE ROYAL FREQUENCY", theme: "paper" },
  { start: 3300, end: 4020, title: "MAKE\nYOUR MOVE", eyebrow: "YOUR TURN TO DECIDE", theme: "dark" },
  { start: 4020, end: 4680, title: "WHO\nRULES?", eyebrow: "THE FINAL ROUND", theme: "red" },
  { start: 4680, end: KING_QUEEN_DURATION, title: "CHOOSE YOUR FIGHTER", eyebrow: "KING & QUEEN", theme: "dark" },
];

const getChapter = (frame: number) =>
  CHAPTERS.find((chapter) => frame >= chapter.start && frame < chapter.end) ??
  CHAPTERS[CHAPTERS.length - 1];

const beatPulse = (frame: number) => {
  const phase = ((frame % BEAT_FRAMES) + BEAT_FRAMES) % BEAT_FRAMES;
  return Math.pow(Math.max(0, 1 - phase / (BEAT_FRAMES * 0.72)), 3);
};

const PaperTexture: React.FC<{ frame: number }> = ({ frame }) => (
  <svg
    width="1920"
    height="1080"
    viewBox="0 0 1920 1080"
    style={{ position: "absolute", inset: 0, opacity: 0.16 }}
  >
    {Array.from({ length: 42 }, (_, i) => {
      const x = (i * 197 + 53) % 1920;
      const y = (i * 131 + 29) % 1080;
      const drift = Math.sin(frame / 45 + i) * 5;
      return (
        <g key={i} opacity={0.18 + (i % 5) * 0.08}>
          <circle cx={x + drift} cy={y} r={i % 7 === 0 ? 2.5 : 1.2} fill="#26231f" />
          <path d={`M${x - 9} ${y + 12} l18 -4`} stroke="#26231f" strokeWidth="1" />
        </g>
      );
    })}
  </svg>
);

const Grid: React.FC<{ frame: number; light?: boolean }> = ({ frame, light = false }) => {
  const stroke = light ? "rgba(15,15,15,.11)" : "rgba(255,255,255,.10)";
  const shift = (frame * 0.35) % 80;
  return (
    <svg width="1920" height="1080" viewBox="0 0 1920 1080" style={{ position: "absolute", inset: 0 }}>
      {Array.from({ length: 26 }, (_, i) => (
        <line key={`v${i}`} x1={i * 80 + shift} y1="0" x2={i * 80 + shift} y2="1080" stroke={stroke} strokeWidth="1" />
      ))}
      {Array.from({ length: 15 }, (_, i) => (
        <line key={`h${i}`} x1="0" y1={i * 80} x2="1920" y2={i * 80} stroke={stroke} strokeWidth="1" />
      ))}
    </svg>
  );
};

const ParticleField: React.FC<{ frame: number; accent: string }> = ({ frame, accent }) => (
  <svg width="1920" height="1080" viewBox="0 0 1920 1080" style={{ position: "absolute", inset: 0 }}>
    {Array.from({ length: 64 }, (_, i) => {
      const x = (i * 317 + 41) % 1920;
      const baseY = (i * 173 + 67) % 1080;
      const y = (baseY - frame * (0.25 + (i % 4) * 0.12) + 1080) % 1080;
      const pulse = 0.25 + beatPulse(frame + i * 2) * 0.65;
      return <circle key={i} cx={x} cy={y} r={i % 9 === 0 ? 4 : 2} fill={accent} opacity={pulse} />;
    })}
  </svg>
);

const AnimeFighter: React.FC<{
  kind: "king" | "queen";
  frame: number;
  style?: React.CSSProperties;
  active?: boolean;
}> = ({ kind, frame, style, active = true }) => {
  const isKing = kind === "king";
  const prefix = isKing ? "king" : "queen";
  const bob = Math.sin(frame / 8 + (isKing ? 0 : 1.6)) * 7 - beatPulse(frame) * 8;
  const glow = 0.45 + beatPulse(frame) * 0.55;
  const hair = isKing ? "#17151D" : "#D8D9E5";
  const hairShade = isKing ? "#4A2430" : "#9297AE";
  const coat = isKing ? "#171820" : "#24232C";
  const accent = isKing ? "#D94B4D" : "#C5A0D8";
  const eye = isKing ? "#E5B85D" : "#B5D5FF";

  return (
    <div
      style={{
        position: "absolute",
        width: 620,
        height: 820,
        bottom: -45,
        filter: `drop-shadow(0 26px 38px rgba(0,0,0,.32)) drop-shadow(0 0 28px ${isKing ? "rgba(220,68,72," : "rgba(184,151,230,"}${glow * 0.32})`,
        transform: `translateY(${bob}px)`,
        opacity: active ? 1 : 0.42,
        ...style,
      }}
    >
      <svg width="620" height="820" viewBox="0 0 500 700" fill="none">
        <defs>
          <linearGradient id={`${prefix}-coat`} x1="110" y1="310" x2="400" y2="690" gradientUnits="userSpaceOnUse">
            <stop stopColor={isKing ? "#343440" : "#555063"} />
            <stop offset="1" stopColor={coat} />
          </linearGradient>
          <linearGradient id={`${prefix}-hair`} x1="140" y1="60" x2="370" y2="300" gradientUnits="userSpaceOnUse">
            <stop stopColor={hair} />
            <stop offset="1" stopColor={hairShade} />
          </linearGradient>
          <linearGradient id={`${prefix}-cape`} x1="80" y1="330" x2="410" y2="690" gradientUnits="userSpaceOnUse">
            <stop stopColor={accent} stopOpacity=".88" />
            <stop offset=".45" stopColor={coat} />
            <stop offset="1" stopColor="#090A10" />
          </linearGradient>
        </defs>

        {/* Cape and shoulders */}
        <path d="M116 345 Q48 420 38 700 H464 Q447 431 376 344 L250 405Z" fill={`url(#${prefix}-cape)`} stroke={accent} strokeWidth="4" />
        <path d="M132 364 L82 666 L166 624 L221 395Z" fill={isKing ? "#27232D" : "#393345"} stroke={accent} strokeWidth="3" />
        <path d="M368 364 L421 666 L333 624 L279 395Z" fill="#101119" stroke={accent} strokeWidth="3" />
        <path d="M172 330 Q250 370 328 330 L382 700 H118Z" fill={`url(#${prefix}-coat)`} stroke="#C7A45C" strokeWidth="3" />

        {/* Neck and collar */}
        <path d="M210 274 L207 348 L250 382 L293 348 L290 274Z" fill={isKing ? "#E9C5AD" : "#F0D5D4"} />
        <path d="M170 325 L225 360 L250 404 L191 389 L143 348Z" fill="#F1E9DF" stroke="#C7A45C" strokeWidth="3" />
        <path d="M330 325 L275 360 L250 404 L309 389 L357 348Z" fill={isKing ? "#8E2739" : "#6C536F"} stroke="#C7A45C" strokeWidth="3" />
        <path d="M250 386 L233 430 L250 468 L267 430Z" fill={accent} />

        {/* Face */}
        <path d="M170 147 Q174 70 250 68 Q326 70 330 147 L316 250 Q301 306 250 318 Q199 306 184 250Z" fill={isKing ? "#F0C9AF" : "#F5DCD8"} stroke="#3A2730" strokeWidth="3" />
        <path d="M166 186 Q146 173 154 216 Q163 241 181 235Z" fill={isKing ? "#E9BFA8" : "#EECBCB"} stroke="#3A2730" strokeWidth="3" />
        <path d="M334 186 Q354 173 346 216 Q337 241 319 235Z" fill={isKing ? "#E9BFA8" : "#EECBCB"} stroke="#3A2730" strokeWidth="3" />

        {/* Eyes and expression */}
        <path d="M190 197 Q211 178 233 198 Q213 222 190 197Z" fill="#FFF8F0" />
        <path d="M267 198 Q289 178 310 197 Q287 222 267 198Z" fill="#FFF8F0" />
        <ellipse cx="214" cy="199" rx="8" ry="12" fill={eye} />
        <ellipse cx="286" cy="199" rx="8" ry="12" fill={eye} />
        <circle cx="216" cy="200" r="3.5" fill="#17151D" />
        <circle cx="288" cy="200" r="3.5" fill="#17151D" />
        <path d="M187 181 Q210 167 235 182" stroke={hair} strokeWidth="8" strokeLinecap="round" />
        <path d="M265 182 Q290 167 313 181" stroke={hair} strokeWidth="8" strokeLinecap="round" />
        <path d="M248 214 L242 244 L253 246" stroke="#B77D77" strokeWidth="3" strokeLinecap="round" />
        <path d="M229 270 Q250 280 271 269" stroke="#9E555B" strokeWidth="3" strokeLinecap="round" />

        {/* Hair silhouette and bangs */}
        <path d={isKing
          ? "M154 205 Q118 125 158 74 Q181 25 250 37 Q322 20 350 85 Q378 144 344 222 L325 171 L305 139 L282 178 L263 112 L236 172 L214 130 L193 190 L177 166Z"
          : "M151 215 Q117 112 164 64 Q211 5 280 40 Q364 25 357 129 Q386 214 340 332 L315 263 L320 188 L287 147 L270 205 L246 136 L220 201 L193 150 L177 260Z"}
          fill={`url(#${prefix}-hair)`} stroke={isKing ? "#08090D" : "#858AA0"} strokeWidth="5" />
        <path d={isKing
          ? "M167 119 Q206 47 250 80 Q281 38 326 104 L302 151 L282 125 L263 177 L242 124 L218 176 L202 132 L182 163Z"
          : "M163 119 Q204 35 252 82 Q294 26 344 110 L318 165 L296 140 L272 190 L251 135 L226 190 L202 145 L181 174Z"}
          fill={hairShade} opacity=".72" />
        <path d={isKing ? "M157 232 Q119 360 91 470 L127 442 L165 330Z" : "M160 228 Q105 360 81 485 L128 452 L176 310Z"} fill={hair} stroke={hairShade} strokeWidth="4" />
        <path d={isKing ? "M338 226 Q376 352 409 460 L365 430 L327 315Z" : "M340 224 Q395 350 432 470 L383 442 L325 300Z"} fill={hair} stroke={hairShade} strokeWidth="4" />

        {/* Crown */}
        <path d="M181 78 L173 25 L210 49 L250 8 L289 49 L327 25 L319 81Z" fill="#D9B45F" stroke="#77552A" strokeWidth="5" />
        <path d="M183 72 H317 L309 91 H191Z" fill="#F0D58C" stroke="#77552A" strokeWidth="4" />
        <circle cx="250" cy="35" r="11" fill={accent} stroke="#FFF0B8" strokeWidth="4" />
        <circle cx="202" cy="58" r="7" fill="#FFF0B8" />
        <circle cx="298" cy="58" r="7" fill="#FFF0B8" />

        {/* Gold chains, insignia and trim */}
        <path d="M155 350 Q250 445 345 350" stroke="#E3C06F" strokeWidth="7" fill="none" />
        <path d="M175 363 Q250 454 325 363" stroke="#8B6B37" strokeWidth="3" fill="none" />
        <path d="M250 430 L268 455 L250 480 L232 455Z" fill="#E8C46D" stroke="#77552A" strokeWidth="4" />
        <circle cx="250" cy="454" r="7" fill={accent} />
        <path d="M124 400 L163 424 M376 400 L337 424" stroke="#D9B45F" strokeWidth="6" />
        <path d="M103 456 L148 472 M397 456 L352 472" stroke={accent} strokeWidth="5" />
        <path d="M129 514 L171 531 M371 514 L329 531" stroke="#D9B45F" strokeWidth="4" />
      </svg>
    </div>
  );
};

const Waveform: React.FC<{ frame: number; color: string }> = ({ frame, color }) => (
  <div style={{ position: "absolute", left: 80, right: 80, bottom: 45, height: 100, display: "flex", alignItems: "center", gap: 8, opacity: 0.92 }}>
    {Array.from({ length: 72 }, (_, i) => {
      const wave = Math.abs(Math.sin(frame / 13 + i * 0.47) * Math.cos(frame / 29 + i * 0.13));
      const kick = beatPulse(frame - i * 0.9);
      const height = 12 + wave * 36 + kick * (i % 5 === 0 ? 58 : 30);
      return <div key={i} style={{ flex: 1, height, borderRadius: 5, background: color, opacity: 0.35 + wave * 0.5 + kick * 0.15 }} />;
    })}
  </div>
);

const FrameDetails: React.FC<{ frame: number; chapter: Chapter; dark: boolean }> = ({ frame, chapter, dark }) => {
  const color = dark ? "rgba(255,255,255,.7)" : "rgba(18,18,18,.65)";
  return (
    <>
      <div style={{ position: "absolute", top: 36, left: 54, right: 54, display: "flex", justifyContent: "space-between", color, fontFamily: "Arial, sans-serif", fontSize: 16, fontWeight: 800, letterSpacing: 3 }}>
        <span>ROYAL FREQUENCY / VISUAL MIX</span>
        <span>NO. 01 — {String(Math.floor(frame / FPS)).padStart(3, "0")} SEC</span>
      </div>
      <div style={{ position: "absolute", left: 54, top: 78, width: 48, height: 4, background: "#E64B4F" }} />
      <div style={{ position: "absolute", bottom: 32, left: 54, color, fontFamily: "Arial, sans-serif", fontSize: 13, letterSpacing: 2, fontWeight: 700 }}>
        {chapter.eyebrow}
      </div>
      <div style={{ position: "absolute", bottom: 32, right: 54, color, fontFamily: "Arial, sans-serif", fontSize: 13, letterSpacing: 2 }}>
        123 BPM / 4:4
      </div>
      <div style={{ position: "absolute", inset: 18, border: `1px solid ${dark ? "rgba(255,255,255,.24)" : "rgba(0,0,0,.2)"}`, pointerEvents: "none" }} />
      {[0, 1, 2, 3].map((i) => (
        <div key={i} style={{ position: "absolute", width: 24, height: 24, left: i % 2 === 0 ? 18 : undefined, right: i % 2 === 1 ? 18 : undefined, top: i < 2 ? 18 : undefined, bottom: i >= 2 ? 18 : undefined, borderColor: "#E64B4F", borderStyle: "solid", borderWidth: i === 0 ? "2px 0 0 2px" : i === 1 ? "2px 2px 0 0" : i === 2 ? "0 0 2px 2px" : "0 2px 2px 0" }} />
      ))}
    </>
  );
};

const ChapterTitle: React.FC<{ frame: number; chapter: Chapter; dark: boolean; index: number }> = ({ frame, chapter, dark, index }) => {
  const local = Math.max(0, frame - chapter.start);
  const enter = spring({ frame: local, fps: FPS, config: { damping: 18, stiffness: 110, mass: 0.8 } });
  const fadeOut = interpolate(frame, [chapter.end - 16, chapter.end], [1, 0], clamp);
  const accent = chapter.theme === "red" ? "#FFE9DE" : "#E64B4F";
  const lines = chapter.title.split("\n");
  return (
    <div style={{ position: "absolute", left: 120, top: "50%", transform: `translateY(-50%) translateX(${(1 - enter) * (index % 2 === 0 ? -90 : 90)}px)`, opacity: Math.min(1, enter) * fadeOut, maxWidth: 980, zIndex: 8 }}>
      <div style={{ fontFamily: "Arial, sans-serif", color: accent, fontSize: 22, fontWeight: 900, letterSpacing: 7, marginBottom: 28 }}>{chapter.eyebrow}</div>
      <div style={{ fontFamily: "Arial Black, Arial, sans-serif", fontSize: index === 0 ? 108 : 142, fontWeight: 1000, lineHeight: 0.9, letterSpacing: -7, color: dark ? "#F7F4ED" : "#171717", whiteSpace: "pre-line", textShadow: dark ? "0 12px 38px rgba(0,0,0,.25)" : "none" }}>
        {lines.map((line, i) => (
          <div key={line} style={{ color: i === lines.length - 1 && index % 2 === 1 ? "#E64B4F" : undefined }}>{line}</div>
        ))}
      </div>
      <div style={{ width: 220, height: 8, marginTop: 34, background: "#E64B4F", transform: `scaleX(${Math.max(0, enter)})`, transformOrigin: "left" }} />
    </div>
  );
};

const FighterLabel: React.FC<{ name: string; number: string; side: "left" | "right"; frame: number; light?: boolean }> = ({ name, number, side, frame, light = false }) => {
  const color = light ? "#171717" : "#F8F5EF";
  const x = side === "left" ? 90 : undefined;
  const right = side === "right" ? 90 : undefined;
  const slide = interpolate(frame % 180, [0, 30, 180], [24, 0, -10], clamp);
  return (
    <div style={{ position: "absolute", left: x, right, top: 160, zIndex: 10, color, transform: `translateY(${slide}px)`, textAlign: side === "left" ? "left" : "right" }}>
      <div style={{ fontSize: 18, fontWeight: 900, letterSpacing: 5, color: "#E64B4F" }}>{number} / ROYAL CLASS</div>
      <div style={{ fontFamily: "Arial Black, Arial, sans-serif", fontSize: 78, fontWeight: 1000, letterSpacing: -3 }}>{name}</div>
      <div style={{ fontSize: 15, letterSpacing: 3, marginTop: 10, opacity: 0.7 }}>SELECTED CHARACTER</div>
    </div>
  );
};

const SceneGraphic: React.FC<{ frame: number; index: number; dark: boolean }> = ({ frame, index, dark }) => {
  const pulse = beatPulse(frame);
  const color = dark ? "#F5F0E8" : "#171717";
  return (
    <>
      <div style={{ position: "absolute", width: 690 + pulse * 32, height: 690 + pulse * 32, border: `2px solid ${dark ? "rgba(255,255,255,.13)" : "rgba(0,0,0,.13)"}`, borderRadius: "50%", left: "50%", top: "50%", transform: "translate(-50%,-50%)" }} />
      <div style={{ position: "absolute", width: 850, height: 850, border: `1px dashed ${dark ? "rgba(255,255,255,.17)" : "rgba(0,0,0,.17)"}`, borderRadius: "50%", left: "50%", top: "50%", transform: `translate(-50%,-50%) rotate(${frame * 0.025}deg)` }} />
      <div style={{ position: "absolute", right: 90, top: 150, fontFamily: "Arial, sans-serif", fontSize: 18, color, letterSpacing: 4, opacity: 0.5 }}>FIG. 0{index + 1}</div>
      <div style={{ position: "absolute", right: 90, top: 182, width: 70, height: 3, background: "#E64B4F" }} />
    </>
  );
};

export const KingQueenMusicVideo: React.FC = () => {
  const frame = useCurrentFrame();
  const chapter = getChapter(frame);
  const index = CHAPTERS.indexOf(chapter);
  const dark = chapter.theme !== "paper";
  const bg = chapter.theme === "paper" ? "#F1EEE7" : chapter.theme === "red" ? "#E64B4F" : "#111116";
  const foreground = dark ? "#F7F4ED" : "#171717";
  const pulse = beatPulse(frame);
  const transition = interpolate(frame % 570, [0, 24, 570], [0.96, 1, 1.015], { ...clamp, easing: Easing.out(Easing.cubic) });

  let kingStyle: React.CSSProperties = { left: 720, transform: `translateX(-50%) scale(${0.9 + pulse * 0.025})` };
  let queenStyle: React.CSSProperties = { left: 1240, transform: `translateX(-50%) scale(${0.9 + pulse * 0.025})` };

  if (index === 0) {
    kingStyle = { left: 690, transform: "translateX(-50%) scale(.66)" };
    queenStyle = { left: 1240, transform: "translateX(-50%) scale(.66)" };
  } else if (index === 1 || index === 4 || index === 5 || index === 6 || index === 8) {
    kingStyle = { left: 590, transform: `translateX(-50%) scale(${0.88 + pulse * 0.025})` };
    queenStyle = { left: 1340, transform: `translateX(-50%) scale(${0.88 + pulse * 0.025})` };
  } else if (index === 2) {
    kingStyle = { left: 1390, transform: `translateX(-50%) scale(${1.12 + pulse * 0.03})` };
    queenStyle = { left: 1820, transform: "translateX(-50%) scale(.68)" };
  } else if (index === 3) {
    kingStyle = { left: 100, transform: "translateX(-50%) scale(.68)" };
    queenStyle = { left: 1160, transform: `translateX(-50%) scale(${1.12 + pulse * 0.03})` };
  } else if (index === 7) {
    kingStyle = { left: 620, transform: `translateX(-50%) scale(${1.0 + pulse * 0.035})` };
    queenStyle = { left: 1300, transform: `translateX(-50%) scale(${1.0 + pulse * 0.035})` };
  }

  const showKing = index !== 3;
  const showQueen = index !== 2;

  return (
    <AbsoluteFill style={{ backgroundColor: bg, overflow: "hidden", transform: `scale(${transition})` }}>
      <Audio src={staticFile("audio/king-and-queen.mp3")} volume={1} />
      {chapter.theme === "paper" && <PaperTexture frame={frame} />}
      <Grid frame={frame} light={!dark} />
      <ParticleField frame={frame} accent={chapter.theme === "paper" ? "#D84B4F" : "#E6C77D"} />
      <SceneGraphic frame={frame} index={index} dark={dark} />

      <div style={{ position: "absolute", inset: 0, background: `radial-gradient(circle at 50% 48%, transparent 20%, ${dark ? "rgba(0,0,0,.30)" : "rgba(20,18,15,.08)"} 100%)` }} />

      {showKing && <AnimeFighter kind="king" frame={frame} style={kingStyle} active={index === 2 || index === 4 || index === 7} />}
      {showQueen && <AnimeFighter kind="queen" frame={frame} style={queenStyle} active={index === 3 || index === 4 || index === 7} />}

      {index === 1 && (
        <>
          <div style={{ position: "absolute", top: 0, bottom: 0, left: "50%", width: 4, background: "#E64B4F", boxShadow: "0 0 40px #E64B4F" }} />
          <FighterLabel name="THE KING" number="01" side="left" frame={frame} />
          <FighterLabel name="THE QUEEN" number="02" side="right" frame={frame} />
          <div style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%,-50%)", zIndex: 15, background: "#E64B4F", color: "white", fontSize: 30, fontWeight: 1000, padding: "16px 22px", border: "5px solid #111116" }}>VS</div>
        </>
      )}

      {index === 2 && <FighterLabel name="THE KING" number="01" side="left" frame={frame} />}
      {index === 3 && <FighterLabel name="THE QUEEN" number="02" side="right" frame={frame} light />}

      {index === 4 && (
        <div style={{ position: "absolute", top: 125, left: 0, right: 0, textAlign: "center", zIndex: 12, color: foreground, fontFamily: "Arial Black, Arial, sans-serif", fontSize: 92, fontWeight: 1000, letterSpacing: -5 }}>
          KING <span style={{ color: "#E64B4F" }}>×</span> QUEEN
        </div>
      )}

      {index === 5 && (
        <div style={{ position: "absolute", left: 110, top: 170, zIndex: 12, fontFamily: "Arial Black, Arial, sans-serif", fontSize: 112, lineHeight: 0.9, color: foreground, letterSpacing: -6 }}>
          <div>TWO SIDES.</div><div style={{ color: "#E64B4F" }}>ONE BEAT.</div>
        </div>
      )}

      {index === 6 && (
        <div style={{ position: "absolute", left: 150, top: 210, zIndex: 12, fontFamily: "Arial Black, Arial, sans-serif", fontSize: 140, lineHeight: 0.86, letterSpacing: -8, color: foreground }}>
          <div>MAKE</div><div style={{ color: "#E64B4F" }}>YOUR</div><div>MOVE.</div>
        </div>
      )}

      {index === 7 && (
        <div style={{ position: "absolute", top: 120, left: 0, right: 0, zIndex: 12, textAlign: "center", fontFamily: "Arial Black, Arial, sans-serif", fontSize: 154, color: "#FFF5EA", letterSpacing: -9, textShadow: "0 12px 40px rgba(0,0,0,.2)" }}>
          WHO RULES?
        </div>
      )}

      {(index === 0 || index === 8) && (
        <div style={{ position: "absolute", left: 0, right: 0, top: 130, textAlign: "center", zIndex: 14, color: foreground }}>
          <div style={{ fontFamily: "Arial, sans-serif", fontSize: 20, letterSpacing: 9, fontWeight: 900, color: "#E64B4F" }}>A ROYAL SHOWDOWN</div>
          <div style={{ fontFamily: "Arial Black, Arial, sans-serif", fontSize: 112, fontWeight: 1000, lineHeight: 0.9, letterSpacing: -7, marginTop: 18 }}>KING <span style={{ color: "#E64B4F" }}>&</span> QUEEN</div>
          <div style={{ fontFamily: "Arial, sans-serif", fontSize: 24, letterSpacing: 10, fontWeight: 900, marginTop: 20 }}>CHOOSE YOUR FIGHTER</div>
        </div>
      )}

      <Waveform frame={frame} color={chapter.theme === "paper" ? "#E64B4F" : "#F1EEE7"} />
      <FrameDetails frame={frame} chapter={chapter} dark={dark} />
    </AbsoluteFill>
  );
};
