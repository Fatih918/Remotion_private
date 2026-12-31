import React from "react";
import {
  AbsoluteFill,
  Easing,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

export const ANNO_MMXXVII_FPS = 30;
export const ANNO_MMXXVII_DURATION = 30 * ANNO_MMXXVII_FPS;

const INK = "#321d1b";
const WINE = "#742b32";
const GOLD = "#b58a43";
const PALE_GOLD = "#e5c985";
const PAPER = "#ead9ad";
const DARK_PAPER = "#c9ad78";

const clamp = {
  extrapolateLeft: "clamp" as const,
  extrapolateRight: "clamp" as const,
};

const fade = (frame: number, start: number, end: number, fadeIn = 18, fadeOut = 18) =>
  fadeOut <= 0
    ? interpolate(frame, [start, start + fadeIn, end], [0, 1, 1], clamp)
    : interpolate(
        frame,
        [start, start + fadeIn, end - fadeOut, end],
        [0, 1, 1, 0],
        clamp,
      );

const Parchment: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const lightX = 50 + Math.sin(frame / 95) * 9;

  return (
    <AbsoluteFill style={{ backgroundColor: PAPER, overflow: "hidden" }}>
      <svg width={width} height={height} viewBox="0 0 1080 1920" preserveAspectRatio="none">
        <defs>
          <linearGradient id="anno-paper" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f3e6c5" />
            <stop offset="48%" stopColor={PAPER} />
            <stop offset="100%" stopColor={DARK_PAPER} />
          </linearGradient>
          <radialGradient id="anno-vignette" cx={`${lightX}%`} cy="38%" r="75%">
            <stop offset="0%" stopColor="#fff4d8" stopOpacity=".35" />
            <stop offset="72%" stopColor="#7b4b2b" stopOpacity=".04" />
            <stop offset="100%" stopColor="#4a2b20" stopOpacity=".34" />
          </radialGradient>
          <filter id="anno-grain">
            <feTurbulence type="fractalNoise" baseFrequency=".72" numOctaves="3" stitchTiles="stitch" />
            <feColorMatrix type="saturate" values="0" />
            <feComponentTransfer>
              <feFuncA type="table" tableValues="0 .11" />
            </feComponentTransfer>
          </filter>
        </defs>
        <rect width="1080" height="1920" fill="url(#anno-paper)" />
        <rect width="1080" height="1920" fill="url(#anno-vignette)" />
        <rect width="1080" height="1920" filter="url(#anno-grain)" opacity=".22" />
      </svg>
      <div style={{
        position: "absolute",
        inset: 0,
        opacity: 0.13,
        backgroundImage: "repeating-linear-gradient(8deg, transparent 0 23px, rgba(91,55,31,.16) 24px, transparent 25px 48px)",
        mixBlendMode: "multiply",
      }} />
    </AbsoluteFill>
  );
};

const IlluminatedBorder: React.FC = () => {
  const frame = useCurrentFrame();
  const draw = interpolate(frame, [0, 65], [0, 1], { easing: Easing.out(Easing.cubic), ...clamp });
  return (
    <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
      <g fill="none" stroke={GOLD} strokeWidth="5" opacity=".88" strokeDasharray="1" strokeDashoffset={1 - draw}>
        <rect x="42" y="42" width="996" height="1836" rx="5" />
        <rect x="61" y="61" width="958" height="1798" rx="3" strokeWidth="2" />
        <path d="M92 260 V92 H260 M820 92 H988 V260 M92 1660 V1828 H260 M820 1828 H988 V1660" strokeWidth="7" />
      </g>
      {[[92,92],[988,92],[92,1828],[988,1828]].map(([x,y], i) => (
        <g key={i} transform={`translate(${x} ${y})`} fill={WINE} stroke={GOLD} strokeWidth="3">
          <path d="M0 0 C-4 -52 48 -66 70 -35 C94 -3 55 20 34 5 C17 -7 31 -28 46 -21 C57 -16 51 -4 43 -8" />
          <circle cx="0" cy="0" r="11" fill={PALE_GOLD} />
        </g>
      ))}
      <g fill={GOLD} opacity=".9">
        {Array.from({ length: 8 }, (_, i) => (
          <g key={i} transform={`translate(540 ${120 + i * 240})`}>
            <path d="M0 -23 C-9 -7 -9 7 0 23 C9 7 9 -7 0 -23Z" />
            <circle r="5" fill={WINE} />
          </g>
        ))}
      </g>
    </svg>
  );
};

const Dust: React.FC = () => {
  const frame = useCurrentFrame();
  const motes = Array.from({ length: 34 }, (_, i) => {
    const x = (i * 137.5 + 80) % 1080;
    const y = (i * 223 + frame * (0.25 + (i % 4) * 0.09)) % 1920;
    const opacity = 0.15 + ((Math.sin(frame / 19 + i) + 1) / 2) * 0.55;
    const size = 2 + (i % 3);
    return { x, y, opacity, size };
  });

  return (
    <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
      {motes.map((mote, i) => (
        <circle key={i} cx={mote.x} cy={mote.y} r={mote.size} fill={i % 3 === 0 ? PALE_GOLD : "#76502d"} opacity={mote.opacity} />
      ))}
    </svg>
  );
};

const ChapterHeading: React.FC<{ kicker: string; title: string; subtitle?: string; frame: number }> = ({
  kicker, title, subtitle, frame,
}) => {
  const rise = interpolate(frame, [0, 24], [28, 0], { easing: Easing.out(Easing.cubic), ...clamp });
  const opacity = interpolate(frame, [0, 16], [0, 1], clamp);
  return (
    <div style={{
      position: "absolute",
      left: 110,
      right: 110,
      top: 275,
      textAlign: "center",
      color: INK,
      opacity,
      transform: `translateY(${rise}px)`,
    }}>
      <div style={{ fontFamily: "Georgia, serif", fontSize: 25, letterSpacing: 8, color: WINE, textTransform: "uppercase" }}>
        {kicker}
      </div>
      <div style={{
        marginTop: 22,
        fontFamily: "'Old English Text MT', 'UnifrakturCook', 'Blackletter', Georgia, serif",
        fontSize: 72,
        lineHeight: 1.08,
        fontWeight: 700,
        textShadow: "1px 2px 0 rgba(255,245,210,.5)",
      }}>
        {title}
      </div>
      {subtitle ? (
        <div style={{ marginTop: 18, fontFamily: "Georgia, serif", fontSize: 25, letterSpacing: 2, color: "#694a32" }}>
          {subtitle}
        </div>
      ) : null}
      <svg viewBox="0 0 440 32" width="440" height="32" style={{ marginTop: 24 }}>
        <path d="M0 16 H170 M270 16 H440 M190 16 C210 -4 230 -4 250 16 C230 36 210 36 190 16Z" fill="none" stroke={GOLD} strokeWidth="2" />
        <circle cx="220" cy="16" r="5" fill={WINE} />
      </svg>
    </div>
  );
};

const OpeningBook: React.FC<{ frame: number }> = ({ frame }) => {
  const open = spring({ frame, fps: 30, config: { damping: 18, stiffness: 75, mass: 1.1 } });
  const tilt = interpolate(open, [0, 1], [13, 0]);
  const scale = interpolate(open, [0, 1], [0.82, 1]);
  return (
    <div style={{ position: "absolute", left: 100, right: 100, top: 650, height: 850, perspective: 1400, transform: `scale(${scale}) rotateX(${tilt}deg)` }}>
      <svg viewBox="0 0 880 850" width="100%" height="100%">
        <defs>
          <linearGradient id="anno-book-left" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f5e9c8"/><stop offset="1" stopColor="#c6a878"/>
          </linearGradient>
          <linearGradient id="anno-book-right" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f8edcf"/><stop offset="1" stopColor="#d2b783"/>
          </linearGradient>
        </defs>
        <path d="M440 94 C300 35 170 42 55 105 L55 755 C185 694 315 690 440 760Z" fill="url(#anno-book-left)" stroke={WINE} strokeWidth="9" />
        <path d="M440 94 C580 35 710 42 825 105 L825 755 C695 694 565 690 440 760Z" fill="url(#anno-book-right)" stroke={WINE} strokeWidth="9" />
        <path d="M440 95 V760" stroke="#8d6237" strokeWidth="13" />
        <path d="M90 145 Q260 88 405 145 V700 Q250 645 90 705Z M475 145 Q620 88 790 145 V705 Q630 645 475 700Z" fill="none" stroke={GOLD} strokeWidth="4" />
        <g fill={WINE} opacity=".9">
          <path d="M125 190 Q160 155 195 190 Q160 225 125 190Z M685 190 Q720 155 755 190 Q720 225 685 190Z" />
          <path d="M125 650 Q160 615 195 650 Q160 685 125 650Z M685 650 Q720 615 755 650 Q720 685 685 650Z" />
        </g>
        <g fill={INK} fontFamily="Georgia, serif" textAnchor="middle">
          <text x="250" y="335" fontSize="35" letterSpacing="7">CHRONICA</text>
          <text x="250" y="390" fontSize="25" letterSpacing="4">TEMPORUM</text>
          <text x="630" y="335" fontSize="35" letterSpacing="7">NOVA</text>
          <text x="630" y="390" fontSize="25" letterSpacing="4">AETAS</text>
        </g>
        <g fill={GOLD}>
          <circle cx="250" cy="470" r="7"/><circle cx="630" cy="470" r="7"/>
          <path d="M215 520 Q250 465 285 520 Q250 575 215 520Z M595 520 Q630 465 665 520 Q630 575 595 520Z"/>
        </g>
      </svg>
    </div>
  );
};

const CelestialWheel: React.FC<{ frame: number }> = ({ frame }) => {
  const rotation = interpolate(frame, [0, 180], [-18, 18], { easing: Easing.inOut(Easing.quad), ...clamp });
  return (
    <svg viewBox="0 0 720 600" width="720" height="600" style={{ position: "absolute", top: 690, left: "50%", marginLeft: -360 }}>
      <g transform={`rotate(${rotation} 360 285)`} fill="none" stroke={GOLD}>
        <circle cx="360" cy="285" r="210" strokeWidth="5"/>
        <circle cx="360" cy="285" r="178" strokeWidth="2"/>
        <circle cx="360" cy="285" r="105" strokeWidth="3"/>
        {Array.from({ length: 24 }, (_, i) => <line key={i} x1="360" y1="66" x2="360" y2="100" strokeWidth={i % 2 === 0 ? 4 : 2} transform={`rotate(${i * 15} 360 285)`}/>)}
        {Array.from({ length: 8 }, (_, i) => <path key={i} d="M360 75 C340 115 340 145 360 165 C380 145 380 115 360 75Z" fill={i % 2 ? WINE : PALE_GOLD} transform={`rotate(${i * 45} 360 285)`}/>)}
      </g>
      <circle cx="360" cy="285" r="75" fill={WINE} stroke={PALE_GOLD} strokeWidth="5"/>
      <circle cx="360" cy="285" r="53" fill="none" stroke={GOLD} strokeWidth="2"/>
      <path d="M360 225 L373 272 L420 285 L373 298 L360 345 L347 298 L300 285 L347 272Z" fill={PALE_GOLD}/>
    </svg>
  );
};

const CastleMiniature: React.FC<{ frame: number }> = ({ frame }) => {
  const reveal = interpolate(frame, [0, 65], [0, 1], { easing: Easing.out(Easing.cubic), ...clamp });
  const y = interpolate(reveal, [0, 1], [70, 0]);
  return (
    <svg viewBox="0 0 900 700" width="900" height="700" style={{ position: "absolute", top: 680, left: "50%", marginLeft: -450, opacity: reveal, transform: `translateY(${y}px)` }}>
      <path d="M45 590 Q190 450 330 540 Q470 420 600 530 Q735 440 855 585 L855 650 L45 650Z" fill="#8c7952" opacity=".55"/>
      <path d="M100 560 Q240 490 350 570 Q500 470 650 560 Q760 500 820 580" fill="none" stroke="#6b583b" strokeWidth="8"/>
      <g fill="#9b3c3b" stroke="#5d2a28" strokeWidth="8">
        <rect x="310" y="300" width="280" height="270"/>
        <rect x="230" y="365" width="110" height="205"/>
        <rect x="560" y="365" width="110" height="205"/>
        <path d="M285 305 L285 185 L365 250 L365 305Z M535 305 L535 185 L615 250 L615 305Z M350 300 L350 120 L450 205 L550 120 L550 300Z"/>
      </g>
      <g fill="#e3c47e" stroke="#5d2a28" strokeWidth="5">
        <path d="M400 570 V435 Q450 365 500 435 V570Z"/>
        <rect x="265" y="420" width="38" height="64" rx="18"/>
        <rect x="617" y="420" width="38" height="64" rx="18"/>
        <rect x="395" y="270" width="38" height="62" rx="18"/>
        <rect x="467" y="270" width="38" height="62" rx="18"/>
      </g>
      <g fill={GOLD}>
        <path d="M285 185 L285 135 L305 160 L325 135 L345 160 L365 135 L365 250Z"/>
        <path d="M535 185 L535 135 L555 160 L575 135 L595 160 L615 135 L615 250Z"/>
        <path d="M350 120 L350 70 L375 95 L400 70 L425 95 L450 70 L475 95 L500 70 L525 95 L550 70 L550 120 L450 205Z"/>
      </g>
      <path d="M60 615 Q450 570 840 615" stroke={WINE} strokeWidth="7" fill="none"/>
      <g fill={WINE}>
        <path d="M145 545 Q165 510 185 545 Q165 580 145 545Z"/>
        <path d="M715 545 Q735 510 755 545 Q735 580 715 545Z"/>
      </g>
    </svg>
  );
};

const PageTurn: React.FC<{ frame: number }> = ({ frame }) => {
  const turn = interpolate(frame, [0, 34], [0, 1], { easing: Easing.inOut(Easing.cubic), ...clamp });
  return (
    <div style={{ position: "absolute", inset: 0, opacity: turn, transformOrigin: "right center", transform: `perspective(1200px) rotateY(${-105 * (1 - turn)}deg)`, background: "linear-gradient(105deg, rgba(71,39,23,.25), rgba(246,231,195,.96) 38%, #d4b987 100%)", boxShadow: "-32px 0 60px rgba(48,29,20,.22)" }}>
      <div style={{ position: "absolute", inset: 70, border: `5px double ${GOLD}` }} />
      <div style={{ position: "absolute", inset: 105, border: `2px solid ${WINE}` }} />
    </div>
  );
};

const FinalIllumination: React.FC<{ frame: number }> = ({ frame }) => {
  const glow = interpolate(frame, [0, 40, 90], [0.05, 0.55, 0.25], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const pulse = 1 + Math.sin(frame / 8) * 0.018;
  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", pointerEvents: "none" }}>
      <div style={{ position: "absolute", width: 900, height: 900, borderRadius: "50%", background: `radial-gradient(circle, rgba(239,199,105,${glow}), transparent 68%)`, transform: `scale(${pulse})`, filter: "blur(12px)" }} />
    </AbsoluteFill>
  );
};

export const AnnoMMXXVII: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const openingOpacity = fade(frame, 0, 150, 12, 24);
  const yearOpacity = fade(frame, 108, 285, 20, 22);
  const kingdomOpacity = fade(frame, 255, 465, 20, 20);
  const turnOpacity = fade(frame, 438, 660, 14, 14);
  const finaleOpacity = fade(frame, 615, 900, 22, 0);
  const titleScale = spring({ frame: Math.max(0, frame - 650), fps, config: { damping: 14, stiffness: 65 } });
  const inkReveal = interpolate(frame, [670, 760], [0, 1], { easing: Easing.out(Easing.cubic), ...clamp });

  return (
    <AbsoluteFill style={{ backgroundColor: PAPER, overflow: "hidden" }}>
      <Parchment />
      <IlluminatedBorder />
      <Dust />

      <div style={{ position: "absolute", inset: 0, opacity: openingOpacity }}>
        <ChapterHeading frame={Math.max(0, frame)} kicker="LIBER CHRONICARUM" title="The Forgotten Chronicle" subtitle="A tale of time, memory, and beginnings" />
        <OpeningBook frame={frame} />
        <div style={{ position: "absolute", top: 1535, width: "100%", textAlign: "center", color: WINE, fontFamily: "Georgia, serif", fontSize: 23, letterSpacing: 6 }}>
          MMXXVI · THE FINAL LEAF
        </div>
      </div>

      <div style={{ position: "absolute", inset: 0, opacity: yearOpacity }}>
        <ChapterHeading frame={Math.max(0, frame - 108)} kicker="ANNUS PRAETERITUS" title="The Passing Year" subtitle="Every ending leaves its mark" />
        <CelestialWheel frame={frame - 108} />
        <div style={{ position: "absolute", top: 1395, width: "100%", textAlign: "center", color: INK, fontFamily: "Georgia, serif", fontSize: 118, letterSpacing: 18, textShadow: "2px 3px 0 rgba(255,245,210,.7)" }}>
          MMXXVI
        </div>
        <div style={{ position: "absolute", top: 1545, width: "100%", textAlign: "center", color: WINE, fontFamily: "Georgia, serif", fontSize: 23, letterSpacing: 5 }}>
          THE WHEEL TURNS, THE YEARS PASS
        </div>
      </div>

      <div style={{ position: "absolute", inset: 0, opacity: kingdomOpacity }}>
        <ChapterHeading frame={Math.max(0, frame - 255)} kicker="REGNUM TEMPORIS" title="The Kingdom of Time" subtitle="Beyond the last horizon, a new dawn waits" />
        <CastleMiniature frame={frame - 255} />
        <div style={{ position: "absolute", top: 1435, width: "100%", textAlign: "center", color: INK, fontFamily: "Georgia, serif", fontSize: 25, letterSpacing: 3 }}>
          FROM THE ASHES OF YESTERDAY
        </div>
      </div>

      <div style={{ position: "absolute", inset: 0, opacity: turnOpacity }}>
        <PageTurn frame={frame - 438} />
        <div style={{ position: "absolute", top: 420, left: 120, right: 120, textAlign: "center", color: WINE, fontFamily: "Georgia, serif", fontSize: 31, letterSpacing: 7 }}>
          NOVA PAGINA
        </div>
        <div style={{ position: "absolute", top: 900, left: 130, right: 130, textAlign: "center", color: INK, fontFamily: "Georgia, serif", fontSize: 40, lineHeight: 1.6, fontStyle: "italic" }}>
          And so the old chapter closes,<br/>that another may be written.
        </div>
      </div>

      <div style={{ position: "absolute", inset: 0, opacity: finaleOpacity }}>
        <FinalIllumination frame={frame - 615} />
        <svg viewBox="0 0 760 760" width="760" height="760" style={{ position: "absolute", top: 410, left: "50%", marginLeft: -380, transform: `scale(${0.82 + titleScale * 0.18})` }}>
          <g fill="none" stroke={GOLD} strokeWidth="5">
            <circle cx="380" cy="380" r="310"/>
            <circle cx="380" cy="380" r="285" strokeWidth="2"/>
            <path d="M380 28 C330 120 330 210 380 260 C430 210 430 120 380 28Z" fill={WINE}/>
            <path d="M380 732 C330 640 330 550 380 500 C430 550 430 640 380 732Z" fill={WINE}/>
            <path d="M28 380 C120 330 210 330 260 380 C210 430 120 430 28 380Z" fill={WINE}/>
            <path d="M732 380 C640 330 550 330 500 380 C550 430 640 430 732 380Z" fill={WINE}/>
            {Array.from({ length: 16 }, (_, i) => <path key={i} d="M380 70 C360 120 360 145 380 165 C400 145 400 120 380 70Z" transform={`rotate(${i * 22.5} 380 380)`} fill={i % 2 ? PALE_GOLD : WINE}/>)}
          </g>
          <circle cx="380" cy="380" r="218" fill="rgba(245,229,190,.28)" stroke={WINE} strokeWidth="4"/>
          <path d="M380 190 L415 345 L570 380 L415 415 L380 570 L345 415 L190 380 L345 345Z" fill="rgba(181,138,67,.18)" stroke={GOLD} strokeWidth="3"/>
        </svg>
        <div style={{ position: "absolute", top: 775, width: "100%", textAlign: "center", color: WINE, fontFamily: "Georgia, serif", fontSize: 27, letterSpacing: 9, opacity: inkReveal }}>
          ANNO DOMINI
        </div>
        <div style={{
          position: "absolute",
          top: 890,
          width: "100%",
          textAlign: "center",
          color: INK,
          fontFamily: "'Old English Text MT', 'UnifrakturCook', 'Blackletter', Georgia, serif",
          fontWeight: 700,
          fontSize: 145,
          letterSpacing: 8,
          opacity: inkReveal,
          transform: `scale(${0.9 + inkReveal * 0.1})`,
          textShadow: "2px 3px 0 rgba(255,245,210,.8), 0 0 22px rgba(181,138,67,.28)",
        }}>
          MMXXVII
        </div>
        <div style={{ position: "absolute", top: 1245, width: "100%", textAlign: "center", color: WINE, fontFamily: "Georgia, serif", fontSize: 45, letterSpacing: 5, opacity: inkReveal }}>
          HAPPY NEW YEAR
        </div>
        <div style={{ position: "absolute", top: 1330, width: "100%", textAlign: "center", color: "#65462e", fontFamily: "Georgia, serif", fontSize: 23, letterSpacing: 4, fontStyle: "italic", opacity: inkReveal }}>
          A NEW CHAPTER BEGINS
        </div>
        <div style={{ position: "absolute", top: 1570, width: "100%", textAlign: "center", color: WINE, fontFamily: "Georgia, serif", fontSize: 21, letterSpacing: 7, opacity: inkReveal }}>
          FINIS · INITIUM
        </div>
      </div>

      <div style={{ position: "absolute", inset: 0, pointerEvents: "none", background: "linear-gradient(90deg, rgba(57,35,22,.12), transparent 12%, transparent 88%, rgba(57,35,22,.12))", mixBlendMode: "multiply" }} />
    </AbsoluteFill>
  );
};
