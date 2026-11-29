import React from "react";
import {
  AbsoluteFill,
  Audio,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { flatEarthTheme as theme } from "../theme";

export const FLAT_EARTH_FPS = 30;
export const FLAT_EARTH_DURATION = 60 * FLAT_EARTH_FPS;

type Scene = {
  start: number;
  end: number;
  eyebrow: string;
  title: string;
  subtitle: string;
  visual: "globe" | "disc" | "gravity" | "sky" | "satellite" | "routes" | "evidence" | "reveal";
  accent?: string;
};

const SCENES: Scene[] = [
  // Scene boundaries follow the approved ElevenLabs narration timestamps.
  // Voice-over remains one continuous audio track across the full composition.
  { start: 0, end: 180, eyebrow: "EKSPERIMEN PIKIRAN", title: "BAGAIMANA JIKA", subtitle: "BUMI SEBENARNYA DATAR?", visual: "globe", accent: "DATAR?" },
  { start: 180, end: 360, eyebrow: "BAYANGKAN DUNIA INI", title: "SEBUAH CAKRAM", subtitle: "DENGAN MANUSIA DI ATAS PERMUKAANNYA.", visual: "disc", accent: "CAKRAM" },
  { start: 360, end: 570, eyebrow: "MASALAH PERTAMA", title: "GRAVITASI", subtitle: "ARAH TARIKANNYA BERUBAH DEKAT TEPI.", visual: "gravity", accent: "GRAVITASI" },
  { start: 570, end: 780, eyebrow: "MASALAH KEDUA", title: "MATAHARI DAN WAKTU", subtitle: "BAGAIMANA SIANG, MALAM, DAN ZONA WAKTU?", visual: "sky", accent: "WAKTU" },
  { start: 780, end: 990, eyebrow: "MASALAH KETIGA", title: "SATELIT DAN GPS", subtitle: "ORBIT DAN SINYAL HARUS BISA DIJELASKAN.", visual: "satellite", accent: "GPS" },
  { start: 990, end: 1170, eyebrow: "MASALAH KEEMPAT", title: "RUTE PENERBANGAN", subtitle: "GEOMETRINYA HARUS TETAP KONSISTEN.", visual: "routes", accent: "PENERBANGAN" },
  { start: 1170, end: 1380, eyebrow: "UJI PENGAMATAN", title: "BUKTI BISA DIUJI", subtitle: "HORIZON, GERHANA, DAN PENGUKURAN GEODETIK.", visual: "evidence", accent: "BUKTI" },
  { start: 1380, end: 1590, eyebrow: "KESIMPULAN ILMIAH", title: "BUMI HAMPIR BULAT", subtitle: "SEDIKIT PEPAT DI BAGIAN KUTUB.", visual: "reveal", accent: "BULAT" },
  { start: 1590, end: 1800, eyebrow: "PENUTUP", title: "UJI GAGASANNYA.", subtitle: "JANGAN BERHENTI PADA KLAIMNYA.", visual: "globe", accent: "UJI" },
];

const clamp = { extrapolateLeft: "clamp" as const, extrapolateRight: "clamp" as const };

const BgMesh: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const driftA = Math.sin(frame / 52) * 44;
  const driftB = Math.cos(frame / 67) * 36;
  return (
    <AbsoluteFill style={{ background: theme.colors.bg, overflow: "hidden" }}>
      <div style={{ position: "absolute", width: width * 1.3, height: width * 1.3, left: -width * 0.48 + driftA, top: -height * 0.28, borderRadius: "50%", background: `radial-gradient(circle, ${theme.colors.primary}26, transparent 66%)`, filter: "blur(52px)" }} />
      <div style={{ position: "absolute", width: width * 1.1, height: width * 1.1, right: -width * 0.5 - driftB, bottom: -height * 0.24, borderRadius: "50%", background: `radial-gradient(circle, ${theme.colors.accent}18, transparent 68%)`, filter: "blur(64px)" }} />
      <div style={{ position: "absolute", inset: 0, opacity: 0.14, backgroundImage: `linear-gradient(${theme.colors.muted}22 1px, transparent 1px), linear-gradient(90deg, ${theme.colors.muted}22 1px, transparent 1px)`, backgroundSize: "72px 72px" }} />
    </AbsoluteFill>
  );
};

const GlobeVisual: React.FC<{ frame: number }> = ({ frame }) => {
  const rotate = frame * 0.22;
  const breathe = 1 + Math.sin(frame / 22) * 0.014;
  return (
    <div style={{ position: "absolute", left: "50%", top: "48%", width: 420, height: 420, marginLeft: -210, marginTop: -210, transform: `scale(${breathe})`, filter: `drop-shadow(0 0 42px ${theme.colors.primary}44)` }}>
      <svg width="420" height="420" viewBox="0 0 420 420">
        <defs>
          <radialGradient id="flat-globe-ocean" cx="32%" cy="26%" r="75%"><stop offset="0%" stopColor={theme.colors.ice}/><stop offset="55%" stopColor={theme.colors.ocean}/><stop offset="100%" stopColor={theme.colors.oceanDeep}/></radialGradient>
          <clipPath id="flat-globe-clip"><circle cx="210" cy="210" r="188"/></clipPath>
        </defs>
        <circle cx="210" cy="210" r="188" fill="url(#flat-globe-ocean)" />
        <g clipPath="url(#flat-globe-clip)" transform={`rotate(${rotate} 210 210)`}>
          <path d="M60 112 L94 76 143 84 165 112 151 146 178 166 154 194 119 202 101 237 74 211 52 169Z" fill={theme.colors.land}/>
          <path d="M152 216 L190 224 207 266 187 304 175 354 145 326 130 280Z" fill={theme.colors.landDark}/>
          <path d="M220 88 L260 67 305 83 329 111 365 123 354 157 317 161 290 188 260 166 229 178 207 137Z" fill={theme.colors.landLight}/>
          <path d="M235 195 L276 180 311 205 315 244 289 276 279 321 251 334 224 292 211 249Z" fill={theme.colors.land}/>
          <path d="M342 282 L379 267 404 294 392 329 359 341 338 314Z" fill={theme.colors.landAlt}/>
          <path d="M28 210 Q210 180 392 210 M28 272 Q210 242 392 272" fill="none" stroke={theme.colors.mapLine} strokeOpacity=".25" strokeWidth="3"/>
        </g>
        <circle cx="210" cy="210" r="188" fill="none" stroke={theme.colors.primary} strokeWidth="4"/>
        <ellipse cx="210" cy="210" rx="76" ry="188" fill="none" stroke={theme.colors.highlight} strokeOpacity=".35" strokeWidth="2"/>
      </svg>
    </div>
  );
};

const DiscVisual: React.FC<{ frame: number }> = ({ frame }) => {
  const lift = interpolate(frame, [0, 35], [65, 0], { easing: theme.ease.out, ...clamp });
  const spin = interpolate(frame, [0, 180], [-7, 4], { easing: theme.ease.inOut, ...clamp });
  return (
    <div style={{ position: "absolute", left: "50%", top: "49%", width: 500, height: 330, marginLeft: -250, marginTop: -165, transform: `translateY(${lift}px) rotateX(58deg) rotateZ(${spin}deg)`, transformStyle: "preserve-3d", filter: `drop-shadow(0 36px 38px ${theme.colors.primary}30)` }}>
      <div style={{ position: "absolute", inset: 0, borderRadius: "50%", background: `radial-gradient(ellipse at 35% 28%, ${theme.colors.oceanMid}, ${theme.colors.ocean} 52%, ${theme.colors.deep} 100%)`, border: `5px solid ${theme.colors.primary}`, boxShadow: `inset 0 -22px 30px ${theme.colors.shadow}88, 0 0 34px ${theme.colors.primary}44` }}>
        <div style={{ position: "absolute", inset: "12%", border: `2px solid ${theme.colors.mapLine}55`, borderRadius: "50%" }} />
        <div style={{ position: "absolute", inset: "28% 8%", borderTop: `2px solid ${theme.colors.mapLine}55`, borderBottom: `2px solid ${theme.colors.mapLine}55`, borderRadius: "50%" }} />
        <div style={{ position: "absolute", left: "48%", top: "18%", width: "25%", height: "25%", background: theme.colors.land, borderRadius: "60% 30% 55% 40%" }} />
        <div style={{ position: "absolute", left: "24%", top: "42%", width: "18%", height: "22%", background: theme.colors.landLight, borderRadius: "40% 60% 35% 55%" }} />
      </div>
      <div style={{ position: "absolute", left: "50%", top: "96%", transform: "translateX(-50%)", width: 500, height: 28, borderRadius: "50%", background: theme.colors.shadow, filter: "blur(20px)", opacity: 0.8 }} />
    </div>
  );
};

const GravityVisual: React.FC<{ frame: number }> = ({ frame }) => {
  const pulse = 1 + Math.sin(frame / 9) * 0.035;
  return (
    <svg viewBox="0 0 720 640" width="100%" height="100%" style={{ position: "absolute", inset: 0 }}>
      <defs><marker id="gravity-inward-arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6" fill="none" stroke={theme.colors.accent} strokeWidth="1.5"/></marker></defs>
      <circle cx="360" cy="320" r="150" fill={theme.colors.ocean} stroke={theme.colors.primary} strokeWidth="4" />
      <ellipse cx="360" cy="320" rx="150" ry="44" fill="none" stroke={theme.colors.mapLine} strokeWidth="2"/>
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        const x1 = 360 + Math.cos(a) * 185;
        const y1 = 320 + Math.sin(a) * 185;
        const x2 = 360 + Math.cos(a) * 285;
        const y2 = 320 + Math.sin(a) * 285;
        return <g key={i}><line x1={x2} y1={y2} x2={x1} y2={y1} stroke={theme.colors.accent} strokeWidth="4" opacity={0.75} markerEnd="url(#gravity-inward-arrow)"/><circle cx={x2} cy={y2} r="7" fill={theme.colors.accent}/></g>;
      })}
      <g transform={`translate(360 320) scale(${pulse}) translate(-360 -320)`}>
        <circle cx="360" cy="320" r="10" fill={theme.colors.text}/>
      </g>
      <text x="360" y="575" fill={theme.colors.muted} fontSize="18" textAnchor="middle" letterSpacing="3">KOMPONEN TARIKAN MENGARAH KE PUSAT</text>
    </svg>
  );
};

const SkyVisual: React.FC<{ frame: number }> = ({ frame }) => {
  const sunX = interpolate(frame, [0, 180], [115, 600], { easing: theme.ease.inOut, ...clamp });
  return (
    <svg viewBox="0 0 720 620" width="100%" height="100%" style={{ position: "absolute", inset: 0 }}>
      <path d="M70 460 Q360 390 650 460" fill="none" stroke={theme.colors.primary} strokeWidth="4"/>
      <path d="M70 460 L650 460" stroke={theme.colors.muted} strokeOpacity=".25" strokeWidth="2" strokeDasharray="8 10"/>
      <circle cx={sunX} cy="220" r="48" fill={theme.colors.accent}/>
      <circle cx={sunX} cy="220" r="76" fill={theme.colors.accent} opacity=".12"/>
      {Array.from({ length: 7 }, (_, i) => <g key={i} opacity={0.8}><circle cx={100 + i * 86} cy={480 + (i % 2) * 34} r="5" fill={theme.colors.text}/><text x={100 + i * 86} y="548" fill={theme.colors.muted} fontSize="14" textAnchor="middle">{["UTC−8","UTC−5","UTC−3","UTC","UTC+3","UTC+7","UTC+9"][i]}</text></g>)}
      <text x="360" y="610" fill={theme.colors.text} fontSize="18" textAnchor="middle">SIANG • SENJA • MALAM • FAJAR</text>
    </svg>
  );
};

const SatelliteVisual: React.FC<{ frame: number }> = ({ frame }) => {
  const angle = frame * 0.018;
  const x = 360 + Math.cos(angle) * 230;
  const y = 330 + Math.sin(angle) * 110;
  return (
    <svg viewBox="0 0 720 620" width="100%" height="100%" style={{ position: "absolute", inset: 0 }}>
      <circle cx="360" cy="345" r="150" fill={theme.colors.ocean} stroke={theme.colors.primary} strokeWidth="4"/>
      <path d="M245 310 Q360 250 470 330 Q420 440 300 430Z" fill={theme.colors.land} opacity=".9"/>
      <ellipse cx="360" cy="345" rx="245" ry="120" fill="none" stroke={theme.colors.accent} strokeWidth="2" strokeDasharray="10 10"/>
      <g transform={`translate(${x} ${y}) rotate(24)`}>
        <rect x="-24" y="-18" width="48" height="36" rx="6" fill={theme.colors.text}/>
        <rect x="-85" y="-22" width="54" height="44" fill={theme.colors.primary}/>
        <rect x="31" y="-22" width="54" height="44" fill={theme.colors.primary}/>
        <path d="M0 18 L0 50" stroke={theme.colors.accent} strokeWidth="5"/>
      </g>
      <path d={`M${x} ${y+24} L360 345`} stroke={theme.colors.primary} strokeWidth="2" strokeDasharray="6 8" opacity=".8"/>
      <text x="360" y="560" fill={theme.colors.muted} fontSize="18" textAnchor="middle" letterSpacing="2">ORBIT • SINYAL • WAKTU PRESISI</text>
    </svg>
  );
};

const RoutesVisual: React.FC<{ frame: number }> = ({ frame }) => {
  const dash = (frame * 2) % 42;
  return (
    <svg viewBox="0 0 720 620" width="100%" height="100%" style={{ position: "absolute", inset: 0 }}>
      <rect x="74" y="125" width="572" height="350" rx="24" fill={theme.colors.bgAlt} stroke={theme.colors.dim} strokeWidth="2"/>
      {Array.from({ length: 5 }, (_, i) => <path key={i} d={`M90 ${190+i*55} Q360 ${100+i*65} 630 ${190+i*55}`} fill="none" stroke={theme.colors.muted} strokeOpacity=".2" strokeWidth="2"/>)}
      <path d="M145 365 Q250 120 570 270" fill="none" stroke={theme.colors.primary} strokeWidth="5" strokeDasharray="12 10" strokeDashoffset={-dash}/>
      <path d="M155 205 Q410 525 570 330" fill="none" stroke={theme.colors.accent} strokeWidth="4" strokeDasharray="8 12" strokeDashoffset={dash}/>
      {[ [145,365], [570,270], [155,205], [570,330] ].map(([x,y],i)=><circle key={i} cx={x} cy={y} r="10" fill={i%2?theme.colors.accent:theme.colors.primary}/>)}
      <text x="360" y="540" fill={theme.colors.muted} fontSize="18" textAnchor="middle">JARAK DAN ARAH HARUS KONSISTEN</text>
    </svg>
  );
};

const EvidenceVisual: React.FC<{ frame: number }> = ({ frame }) => {
  const rise = interpolate(frame, [0, 50], [42, 0], { easing: theme.ease.out, ...clamp });
  return (
    <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", gap: 24, transform: `translateY(${rise}px)` }}>
      {[
        ["01", "GERHANA BULAN", "Bayangan bumi tampak melengkung"],
        ["02", "CAKRAWALA", "Kapal menghilang dari bagian bawah"],
        ["03", "LANGIT", "Bintang berbeda menurut lintang"],
      ].map(([n,t,d],i)=>(
        <div key={n} style={{ width: 540, padding: "20px 24px", border: `1px solid ${theme.colors.dim}`, borderRadius: 16, background: `${theme.colors.surface}CC`, display: "flex", alignItems: "center", gap: 20, transform: `translateX(${Math.sin(frame/24+i)*4}px)` }}>
          <div style={{ color: theme.colors.primary, fontFamily: theme.fonts.mono, fontSize: 25 }}>{n}</div>
          <div><div style={{ color: theme.colors.text, fontFamily: theme.fonts.display, fontSize: 22 }}>{t}</div><div style={{ color: theme.colors.muted, fontSize: 16, marginTop: 5 }}>{d}</div></div>
        </div>
      ))}
    </div>
  );
};

const Visual: React.FC<{ scene: Scene; frame: number }> = ({ scene, frame }) => {
  switch (scene.visual) {
    case "globe": return <GlobeVisual frame={frame}/>;
    case "disc": return <DiscVisual frame={frame}/>;
    case "gravity": return <GravityVisual frame={frame}/>;
    case "sky": return <SkyVisual frame={frame}/>;
    case "satellite": return <SatelliteVisual frame={frame}/>;
    case "routes": return <RoutesVisual frame={frame}/>;
    case "evidence": return <EvidenceVisual frame={frame}/>;
    case "reveal": return <GlobeVisual frame={frame}/>;
  }
};

const SceneContent: React.FC<{ scene: Scene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const enter = spring({ frame, fps, config: theme.spring.smooth });
  const exit = interpolate(frame, [durationInFrames - 12, durationInFrames - 2], [1, 0], { easing: theme.ease.in, ...clamp });
  const breathe = 1 + Math.sin(frame / 22) * 0.012;
  const titleWords = scene.title.split(" ");
  const subtitleWords = scene.subtitle.split(" ");
  return (
    <AbsoluteFill style={{ opacity: Math.min(1, enter) * exit }}>
      <Visual scene={scene} frame={frame}/>
      <div style={{ position: "absolute", top: 112, left: 48, right: 48, textAlign: "center", color: theme.colors.primary, fontFamily: theme.fonts.mono, fontSize: 16, fontWeight: 700, letterSpacing: 4 }}>{scene.eyebrow}</div>
      <div style={{ position: "absolute", top: 220, left: 40, right: 40, textAlign: "center", transform: `translateY(${(1-enter)*32}px) scale(${0.96+enter*0.04})` }}>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 8, fontFamily: theme.fonts.display, fontSize: 43, lineHeight: 1.08, color: theme.colors.text, letterSpacing: -1.5 }}>
          {titleWords.map((word,i)=>{
            const p = spring({frame: frame-i*4,fps,config:theme.spring.snappy});
            return <span key={i} style={{display:"inline-block",opacity:p,transform:`translateY(${(1-p)*24}px) scale(${0.92+p*0.08})`,color:scene.accent?.includes(word)?theme.colors.primary:theme.colors.text}}>{word}</span>;
          })}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 7, marginTop: 14, fontFamily: theme.fonts.body, fontSize: 19, fontWeight: 600, lineHeight: 1.3, color: theme.colors.muted }}>
          {subtitleWords.map((word,i)=>{
            const p = spring({frame: frame-12-i*3,fps,config:theme.spring.snappy});
            return <span key={i} style={{display:"inline-block",opacity:p,transform:`translateY(${(1-p)*16}px)`}}>{word}</span>;
          })}
        </div>
      </div>
      <div style={{ position: "absolute", bottom: 76, left: 44, right: 44, display: "flex", justifyContent: "space-between", alignItems: "center", color: theme.colors.dim, fontFamily: theme.fonts.mono, fontSize: 12, letterSpacing: 1 }}>
        <span>FIELD NOTES / 00{SCENES.indexOf(scene)+1}</span><span>THOUGHT EXPERIMENT</span>
      </div>
      <div style={{ position: "absolute", left: "50%", bottom: 130, width: 7, height: 7, borderRadius: 8, background: theme.colors.primary, transform: `translateX(-50%) scale(${breathe})`, boxShadow: `0 0 20px ${theme.colors.glow}` }}/>
    </AbsoluteFill>
  );
};

const Grade: React.FC = () => (
  <AbsoluteFill style={{ pointerEvents: "none" }}>
    <AbsoluteFill style={{ background: theme.colors.primary, mixBlendMode: "soft-light", opacity: 0.11 }}/>
    <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.12), transparent 24%, transparent 76%, rgba(0,0,0,0.28))" }}/>
  </AbsoluteFill>
);

const Grain: React.FC = () => {
  const frame = useCurrentFrame();
  const noise = 'url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%27220%27 height=%27220%27%3E%3Cfilter id=%27n%27%3E%3CfeTurbulence type=%27fractalNoise%27 baseFrequency=%270.9%27 numOctaves=%272%27/%3E%3C/filter%3E%3Crect width=%27220%27 height=%27220%27 filter=%27url(%23n)%27 opacity=%270.5%27/%3E%3C/svg%3E")';
  return <AbsoluteFill style={{ pointerEvents: "none", backgroundImage: noise, backgroundSize: "220px", backgroundPosition: `${(frame*7)%220}px ${(frame*13)%220}px`, opacity: 0.045, mixBlendMode: "screen" }}/>;
};

const Vignette: React.FC = () => <AbsoluteFill style={{ pointerEvents: "none", background: "radial-gradient(ellipse at center, transparent 48%, rgba(0,0,0,0.42) 100%)" }}/>;

const AudioDesign: React.FC = () => (
  <>
    <Audio src={staticFile("audio/flat-earth/ambient.wav")} volume={0.22}/>
    <Audio src={staticFile("audio/flat-earth/voiceover.mp3")} volume={1}/>
    {[180,360,540,720,900,1080,1260,1440,1620].map((from,i)=>(
      <Sequence key={from} from={Math.max(0,from-3)} durationInFrames={90}>
        <Audio src={staticFile(i%3===0?"audio/flat-earth/hit.wav":"audio/flat-earth/whoosh.wav")} volume={i%3===0?0.55:0.28}/>
      </Sequence>
    ))}
  </>
);

export const FlatEarthWhatIf: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const progress = interpolate(frame,[0,durationInFrames],[0,100],{easing:theme.ease.inOut,...clamp});
  return (
    <AbsoluteFill style={{ background: theme.colors.bg, overflow: "hidden", fontFamily: theme.fonts.body }}>
      <AudioDesign/>
      <BgMesh/>
      {SCENES.map((scene)=>(
        <Sequence key={scene.start} from={scene.start} durationInFrames={scene.end-scene.start}>
          <SceneContent scene={scene}/>
        </Sequence>
      ))}
      <Grade/>
      <Grain/>
      <Vignette/>
      <div style={{ position:"absolute",top:0,left:0,right:0,height:5,background:`${theme.colors.text}20` }}>
        <div style={{height:"100%",width:`${progress}%`,background:theme.colors.primary,boxShadow:`0 0 18px ${theme.colors.glow}`}}/>
      </div>
    </AbsoluteFill>
  );
};
