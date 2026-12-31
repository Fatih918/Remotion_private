import React, { useMemo } from "react";
import { createTimeline } from "animejs";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";

export const NOX_AETERNA_FPS = 30;
export const NOX_AETERNA_DURATION = 30 * NOX_AETERNA_FPS;

const GOLD = "#c6a15b";
const PALE_GOLD = "#ead39a";
const CRIMSON = "#842633";
const INK = "#08080c";

type SceneState = {
  castle: number;
  crown: number;
  eclipse: number;
  bell: number;
  dawn: number;
  title: number;
  rune: number;
};

const createNoxTimeline = (state: SceneState) => {
  const timeline = createTimeline({
    autoplay: false,
    defaults: { ease: "inOutSine" },
  });

  timeline
    .add(state, { castle: 1, duration: 650, ease: "outExpo" }, 0)
    .add(state, { castle: 0, duration: 550, ease: "inQuad" }, 4400)
    .add(state, { crown: 1, duration: 650, ease: "outExpo" }, 4700)
    .add(state, { crown: 0, duration: 500, ease: "inQuad" }, 9400)
    .add(state, { eclipse: 1, duration: 800, ease: "outExpo" }, 9700)
    .add(state, { eclipse: 0, duration: 700, ease: "inQuad" }, 15300)
    .add(state, { bell: 1, duration: 700, ease: "outExpo" }, 15700)
    .add(state, { bell: 0, duration: 650, ease: "inQuad" }, 21200)
    .add(state, { dawn: 1, duration: 1700, ease: "outExpo" }, 21400)
    .add(state, { dawn: 0.7, duration: 900, ease: "inOutSine" }, 25800)
    .add(state, { title: 1, duration: 1000, ease: "outExpo" }, 26300)
    .add(state, { rune: 1, duration: 900, ease: "outExpo" }, 27000);

  return timeline;
};

const useNoxTimeline = (frame: number, fps: number): SceneState => {
  const state = useMemo<SceneState>(
    () => ({ castle: 0, crown: 0, eclipse: 0, bell: 0, dawn: 0, title: 0, rune: 0 }),
    [],
  );
  const timeline = useMemo(() => createNoxTimeline(state), [state]);
  timeline.seek((frame / fps) * 1000, true);
  return state;
};

const Atmosphere: React.FC<{ frame: number }> = ({ frame }) => {
  return (
    <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 40%, #25212a 0%, #111016 48%, #030306 100%)", overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(0,0,0,.25), transparent 32%, rgba(0,0,0,.72))" }} />
      {Array.from({ length: 9 }, (_, i) => {
        const drift = Math.sin(frame / 48 + i * 1.7) * 70;
        return (
          <div key={i} style={{
            position: "absolute",
            left: -160 + ((i * 191 + drift + 1400) % 1300),
            top: 420 + i * 145,
            width: 430 + (i % 3) * 180,
            height: 105 + (i % 2) * 75,
            borderRadius: "50%",
            background: i % 2 ? "rgba(164,151,156,.055)" : "rgba(92,91,111,.085)",
            filter: "blur(48px)",
          }} />
        );
      })}
      <div style={{ position: "absolute", inset: 0, opacity: .10, backgroundImage: "repeating-linear-gradient(0deg, transparent 0 3px, rgba(255,255,255,.035) 4px, transparent 5px 8px)" }} />
    </AbsoluteFill>
  );
};

const Embers: React.FC<{ frame: number }> = ({ frame }) => (
  <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
    {Array.from({ length: 42 }, (_, i) => {
      const x = (i * 197 + Math.sin(frame / 25 + i) * 36 + 1080) % 1080;
      const y = 1920 - ((frame * (0.55 + (i % 5) * .22) + i * 137) % 2050);
      const opacity = .16 + ((Math.sin(frame / 12 + i) + 1) / 2) * .62;
      return <circle key={i} cx={x} cy={y} r={1.5 + (i % 3)} fill={i % 4 === 0 ? PALE_GOLD : CRIMSON} opacity={opacity} />;
    })}
  </svg>
);

const GothicBorder: React.FC = () => (
  <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: .68, pointerEvents: "none" }}>
    <g fill="none" stroke={GOLD} strokeWidth="2">
      <path d="M58 470 V75 H1022 V470 M58 1450 V1845 H1022 V1450" />
      <path d="M78 440 V96 H1002 V440 M78 1480 V1824 H1002 V1480" strokeWidth="1" />
      <path d="M58 75 Q58 35 100 35 H980 Q1022 35 1022 75 M58 1845 Q58 1885 100 1885 H980 Q1022 1885 1022 1845" />
    </g>
    {[ [58,75,1,1], [1022,75,-1,1], [58,1845,1,-1], [1022,1845,-1,-1] ].map(([x,y,sx,sy], i) => (
      <g key={i} transform={`translate(${x} ${y}) scale(${sx} ${sy})`} fill="none" stroke={GOLD} strokeWidth="3">
        <path d="M0 0 C0 -64 72 -88 102 -42 C128 0 74 34 50 5 C34 -14 53 -34 69 -22" />
        <path d="M0 0 L-28 -28 L-14 -55 L0 -39 L14 -55 L28 -28Z" fill={CRIMSON} />
      </g>
    ))}
  </svg>
);

const Castle: React.FC = () => (
  <svg viewBox="0 0 1000 900" width="1000" height="900" style={{ position: "absolute", top: 590, left: "50%", marginLeft: -500, filter: "drop-shadow(0 28px 34px rgba(0,0,0,.9))" }}>
    <defs>
      <linearGradient id="nox-stone" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#625963"/><stop offset=".48" stopColor="#292630"/><stop offset="1" stopColor="#101016"/></linearGradient>
      <linearGradient id="nox-red" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#a43b43"/><stop offset="1" stopColor="#32121b"/></linearGradient>
    </defs>
    <path d="M25 785 Q190 625 335 735 Q500 570 655 735 Q810 625 975 785 L975 875 H25Z" fill="#0b0a10" stroke="#4d424a" strokeWidth="8"/>
    <g fill="url(#nox-stone)" stroke="#0b0a0e" strokeWidth="12">
      <rect x="270" y="360" width="460" height="430"/><rect x="145" y="450" width="185" height="340"/><rect x="670" y="450" width="185" height="340"/>
      <path d="M120 455 V255 L240 350 L360 255 V455Z M640 455 V255 L760 350 L880 255 V455Z"/>
      <path d="M325 365 V95 L500 230 L675 95 V365Z"/>
    </g>
    <g fill="url(#nox-red)" stroke="#160e15" strokeWidth="8">
      <path d="M160 255 V165 L200 205 L240 165 L280 205 L320 165 L320 255Z"/>
      <path d="M680 255 V165 L720 205 L760 165 L800 205 L840 165 L840 255Z"/>
      <path d="M350 105 V35 L390 75 L430 35 L470 75 L510 35 L550 75 L590 35 L630 75 L650 35 V105 L500 230Z"/>
    </g>
    <g fill="#d49a50">
      <path d="M210 545 Q240 490 270 545 V630 H210Z"/><path d="M730 545 Q760 490 790 545 V630 H730Z"/>
      <path d="M440 790 V625 Q500 530 560 625 V790Z"/>
    </g>
    <path d="M90 830 Q500 755 910 830" stroke={GOLD} strokeOpacity=".45" strokeWidth="3" fill="none"/>
  </svg>
);

const Crown: React.FC<{ frame: number }> = ({ frame }) => (
  <svg viewBox="0 0 760 620" width="760" height="620" style={{ position: "absolute", top: 700, left: "50%", marginLeft: -380, transform: `translateY(${Math.sin(frame / 16) * 8}px) rotate(-3deg)`, filter: "drop-shadow(0 30px 28px rgba(0,0,0,.9))" }}>
    <defs><linearGradient id="nox-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f1d58b"/><stop offset=".45" stopColor="#9f773a"/><stop offset="1" stopColor="#392719"/></linearGradient></defs>
    <ellipse cx="380" cy="475" rx="290" ry="65" fill="#020204" opacity=".8"/>
    <path d="M135 380 L175 145 L290 275 L380 80 L470 275 L585 145 L625 380 Q380 475 135 380Z" fill="url(#nox-gold)" stroke="#241a16" strokeWidth="15"/>
    <path d="M135 380 Q380 475 625 380 L610 455 Q380 545 150 455Z" fill="#6e202a" stroke={GOLD} strokeWidth="10"/>
    <path d="M380 250 L405 315 L475 320 L420 365 L438 435 L380 395 L322 435 L340 365 L285 320 L355 315Z" fill={CRIMSON} stroke={PALE_GOLD} strokeWidth="6"/>
    {[175,290,380,470,585].map((x,i)=><circle key={x} cx={x} cy={[145,275,80,275,145][i]} r="22" fill={i===2?CRIMSON:PALE_GOLD} stroke={GOLD} strokeWidth="8"/>)}
  </svg>
);

const Eclipse: React.FC<{ frame: number }> = ({ frame }) => {
  const pulse = 1 + Math.sin(frame / 11) * .018;
  return (
    <div style={{ position: "absolute", top: 630, left: "50%", width: 590, height: 590, marginLeft: -295, transform: `scale(${pulse}) translateY(${Math.sin(frame/34)*18}px)` }}>
      <div style={{ position: "absolute", inset: -100, borderRadius: "50%", background: "radial-gradient(circle, rgba(154,24,39,.38), rgba(111,16,30,.12) 54%, transparent 72%)", filter: "blur(24px)" }} />
      <div style={{ position: "absolute", inset: 0, borderRadius: "50%", background: "radial-gradient(circle at 38% 35%, #652a34, #170d16 64%, #030306 100%)", boxShadow: "0 0 75px rgba(147,22,40,.6), inset -30px -20px 60px #000" }} />
      <div style={{ position: "absolute", inset: -5, borderRadius: "50%", border: "5px solid rgba(177,48,57,.8)", boxShadow: "0 0 35px #8e1d2b" }} />
    </div>
  );
};

const Bell: React.FC<{ frame: number }> = ({ frame }) => (
  <svg viewBox="0 0 700 820" width="700" height="820" style={{ position: "absolute", top: 560, left: "50%", marginLeft: -350, filter: "drop-shadow(0 25px 35px rgba(0,0,0,.9))" }}>
    <g transform={`rotate(${Math.sin(frame / 6) * 4} 350 150)`}>
      <path d="M350 90 V180" stroke={GOLD} strokeWidth="12"/>
      <path d="M260 230 Q270 110 350 105 Q430 110 440 230 L515 560 Q350 625 185 560Z" fill="#423329" stroke={GOLD} strokeWidth="12"/>
      <path d="M285 240 Q350 180 415 240 L465 520 Q350 560 235 520Z" fill="#8e6836" opacity=".42"/>
      <path d="M185 560 Q350 625 515 560 L500 610 Q350 675 200 610Z" fill="#211a18" stroke={GOLD} strokeWidth="8"/>
      <circle cx="350" cy="615" r="48" fill="#8c672f" stroke={GOLD} strokeWidth="8"/>
    </g>
  </svg>
);

const Dawn: React.FC<{ frame: number }> = ({ frame }) => (
  <AbsoluteFill style={{ pointerEvents: "none", background: `radial-gradient(ellipse at 50% 48%, rgba(221,174,102,${.2 + Math.sin(frame/18)*.045}) 0%, rgba(116,65,44,.12) 28%, transparent 68%)` }}>
    <div style={{ position: "absolute", top: 760, left: -150, width: 1380, height: 570, background: "linear-gradient(180deg, rgba(221,178,111,.2), transparent)", filter: "blur(75px)", transform: "rotate(-8deg)" }} />
  </AbsoluteFill>
);

const FinalSigil: React.FC = () => (
  <svg viewBox="0 0 850 850" width="850" height="850" style={{ position: "absolute", top: 390, left: "50%", marginLeft: -425 }}>
    <g fill="none" stroke={GOLD} strokeWidth="4">
      <circle cx="425" cy="425" r="330"/><circle cx="425" cy="425" r="300" strokeWidth="2"/>
      {Array.from({ length: 12 }, (_,i)=><path key={i} d="M425 70 C390 130 395 180 425 205 C455 180 460 130 425 70Z" fill={i%2?CRIMSON:"#4b3030"} transform={`rotate(${i*30} 425 425)`}/>)}
      <path d="M425 95 L460 350 L715 425 L460 500 L425 755 L390 500 L135 425 L390 350Z" fill="rgba(139,36,47,.18)"/>
    </g>
    <circle cx="425" cy="425" r="212" fill="rgba(8,8,12,.4)" stroke={CRIMSON} strokeWidth="4"/>
  </svg>
);

export const NoxAeterna: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const state = useNoxTimeline(frame, fps);

  return (
    <AbsoluteFill style={{ backgroundColor: INK, overflow: "hidden" }}>
      <Atmosphere frame={frame} />
      <div style={{ position: "absolute", inset: 0, opacity: state.castle }}><Castle /></div>
      <div style={{ position: "absolute", inset: 0, opacity: state.crown }}><Crown frame={frame} /></div>
      <div style={{ position: "absolute", inset: 0, opacity: state.eclipse }}><Eclipse frame={frame} /></div>
      <div style={{ position: "absolute", inset: 0, opacity: state.bell }}><Bell frame={frame} /></div>
      <div style={{ position: "absolute", inset: 0, opacity: state.dawn }}><Dawn frame={frame} /></div>
      <div style={{ position: "absolute", inset: 0, opacity: state.title }}>
        <FinalSigil />
        <div style={{ position: "absolute", top: 800, width: "100%", textAlign: "center", color: PALE_GOLD, fontFamily: "Georgia, serif", fontSize: 24, letterSpacing: 12 }}>
          ANNO DOMINI
        </div>
        <div style={{ position: "absolute", top: 900, width: "100%", textAlign: "center", color: "#e9d8ac", fontFamily: "'Old English Text MT', 'UnifrakturCook', Georgia, serif", fontSize: 142, fontWeight: 700, letterSpacing: 5, textShadow: "0 4px 0 #38261a, 0 0 28px rgba(198,161,91,.38)" }}>
          MMXXVII
        </div>
        <div style={{ position: "absolute", top: 1255, width: "100%", textAlign: "center", color: GOLD, fontFamily: "Georgia, serif", fontSize: 40, letterSpacing: 6 }}>
          HAPPY NEW YEAR
        </div>
        <div style={{ position: "absolute", top: 1340, width: "100%", textAlign: "center", color: "#b6a58c", fontFamily: "Georgia, serif", fontSize: 22, letterSpacing: 5, fontStyle: "italic" }}>
          A NEW ERA RISES FROM THE DARK
        </div>
      </div>
      <GothicBorder />
      <Embers frame={frame} />
      <div style={{ position: "absolute", inset: 0, pointerEvents: "none", background: "linear-gradient(90deg, rgba(0,0,0,.28), transparent 14%, transparent 86%, rgba(0,0,0,.28))" }} />
    </AbsoluteFill>
  );
};
