import React from "react";
import {
  AbsoluteFill,
  Audio,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
} from "remotion";

export const EARTH_STOPS_ROTATING_FPS = 30;
export const EARTH_STOPS_ROTATING_DURATION = 45 * EARTH_STOPS_ROTATING_FPS;


const VOICEOVER_CUES = [
  { file: "01-hook.wav", from: 0, durationSeconds: 2.24 },
  { file: "02-rotation.wav", from: 112, durationSeconds: 2.96 },
  { file: "03-sudden-stop.wav", from: 255, durationSeconds: 2.96 },
  { file: "04-inertia.wav", from: 405, durationSeconds: 4.16 },
  { file: "05-speed.wav", from: 585, durationSeconds: 4.8 },
  { file: "06-ocean.wav", from: 765, durationSeconds: 3.92 },
  { file: "07-day-night.wav", from: 930, durationSeconds: 4.96 },
  { file: "08-ending.wav", from: 1110, durationSeconds: 4.8 },
] as const;

const EarthStopsRotatingVoiceover: React.FC = () => (
  <>
    {VOICEOVER_CUES.map((cue) => (
      <Sequence
        key={cue.file}
        from={cue.from}
        durationInFrames={Math.ceil(
          cue.durationSeconds * EARTH_STOPS_ROTATING_FPS,
        )}
      >
        <Audio
          src={staticFile(`audio/earth-stops-rotating/${cue.file}`)}
          volume={1}
        />
      </Sequence>
    ))}
  </>
);

type Cue = {
  start: number;
  end: number;
  line1: string;
  line2?: string;
  accent?: string;
};

const CUES: Cue[] = [
  { start: 0, end: 112, line1: "BAGAIMANA JIKA BUMI", line2: "BERHENTI BERPUTAR?", accent: "BERHENTI BERPUTAR?" },
  { start: 112, end: 255, line1: "SELAMA INI, KITA", line2: "BERGERAK BERSAMA BUMI", accent: "BERGERAK" },
  { start: 255, end: 405, line1: "TAPI BAYANGKAN", line2: "BUMI BERHENTI MENDADAK", accent: "MENDADAK" },
  { start: 405, end: 585, line1: "ATMOSFER DAN LAUTAN", line2: "TIDAK IKUT BERHENTI", accent: "TIDAK IKUT BERHENTI" },
  { start: 585, end: 765, line1: "DI KHATULISTIWA:", line2: "1.670 KM PER JAM", accent: "1.670 KM PER JAM" },
  { start: 765, end: 930, line1: "LAUTAN AKAN TERUS", line2: "BERGERAK DAN MELUAP", accent: "MELUAP" },
  { start: 930, end: 1110, line1: "SIANG DAN MALAM", line2: "BISA BERLANGSUNG BERBULAN-BULAN", accent: "BERBULAN-BULAN" },
  { start: 1110, end: 1350, line1: "BUMI YANG KITA KENAL", line2: "AKAN BERUBAH TOTAL", accent: "BERUBAH TOTAL" },
];

const clamp = { extrapolateLeft: "clamp" as const, extrapolateRight: "clamp" as const };

const StarField: React.FC = () => {
  const stars = Array.from({ length: 46 }, (_, i) => ({
    x: (i * 137.5 + 23) % 720,
    y: (i * 83.7 + 31) % 1280,
    size: i % 7 === 0 ? 3 : 1.5,
    opacity: 0.25 + ((i * 17) % 60) / 100,
  }));

  return (
    <svg width="720" height="1280" viewBox="0 0 720 1280" style={{ position: "absolute", inset: 0 }}>
      {stars.map((star, i) => (
        <circle key={i} cx={star.x} cy={star.y} r={star.size} fill="#D7E8FF" opacity={star.opacity} />
      ))}
    </svg>
  );
};

const Earth: React.FC<{
  frame: number;
  rotation: number;
  scale?: number;
  x?: number;
  y?: number;
  stopped?: boolean;
}> = ({ frame, rotation, scale = 1, x = 360, y = 570, stopped = false }) => {
  const wobble = stopped
    ? interpolate(frame, [255, 275, 310], [0, -5, 0], clamp)
    : 0;
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: 470,
        height: 470,
        marginLeft: -235,
        marginTop: -235,
        transform: `scale(${scale}) rotate(${wobble}deg)`,
        borderRadius: "50%",
        filter: "drop-shadow(0 0 38px rgba(45,145,255,.34))",
      }}
    >
      <div style={{
        position: "absolute", inset: -18, borderRadius: "50%",
        border: "2px solid rgba(100,190,255,.24)",
        boxShadow: "0 0 42px rgba(55,145,255,.25), inset 0 0 35px rgba(55,145,255,.12)",
      }} />
      <svg width="470" height="470" viewBox="0 0 470 470" style={{ overflow: "visible" }}>
        <defs>
          <radialGradient id="earth-ocean" cx="32%" cy="28%" r="78%">
            <stop offset="0%" stopColor="#4FCBFF" />
            <stop offset="52%" stopColor="#1267B7" />
            <stop offset="100%" stopColor="#061D4A" />
          </radialGradient>
          <radialGradient id="earth-shade" cx="30%" cy="25%" r="78%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity=".22" />
            <stop offset="62%" stopColor="#06152D" stopOpacity="0" />
            <stop offset="100%" stopColor="#020817" stopOpacity=".72" />
          </radialGradient>
          <clipPath id="earth-clip"><circle cx="235" cy="235" r="218" /></clipPath>
        </defs>
        <circle cx="235" cy="235" r="218" fill="url(#earth-ocean)" />
        <g clipPath="url(#earth-clip)">
          <g transform={`rotate(${rotation} 235 235)`}>
            <path d="M85 104 L112 79 151 75 173 91 166 117 187 135 179 159 151 167 141 194 117 206 102 184 79 171 68 142Z" fill="#55C98C" stroke="#A5F3C8" strokeWidth="3" />
            <path d="M163 203 L193 213 207 245 195 275 207 304 190 346 172 371 155 342 151 309 135 279 144 244Z" fill="#3EBB7C" stroke="#A5F3C8" strokeWidth="3" />
            <path d="M228 87 L258 69 296 79 315 101 348 108 366 135 350 155 322 151 302 176 273 164 251 181 230 154 207 143Z" fill="#67D49A" stroke="#B6F7D1" strokeWidth="3" />
            <path d="M244 188 L276 177 306 193 318 222 302 253 282 270 275 309 250 326 229 297 218 264 224 230Z" fill="#48C486" stroke="#A5F3C8" strokeWidth="3" />
            <path d="M338 270 L370 254 398 269 410 300 393 328 360 334 342 314Z" fill="#57C98B" stroke="#A5F3C8" strokeWidth="3" />
            <path d="M40 225 Q110 204 170 224 T300 222 T455 220" fill="none" stroke="#A8E7FF" strokeOpacity=".16" strokeWidth="3" />
            <path d="M30 350 Q130 330 230 350 T440 348" fill="none" stroke="#A8E7FF" strokeOpacity=".13" strokeWidth="3" />
          </g>
          <circle cx="235" cy="235" r="218" fill="url(#earth-shade)" />
          <path d="M20 236 Q235 210 450 236" stroke="#B6ECFF" strokeOpacity=".28" strokeWidth="2" fill="none" />
        </g>
        <circle cx="235" cy="235" r="218" fill="none" stroke="#7EDBFF" strokeWidth="4" strokeOpacity=".8" />
      </svg>
    </div>
  );
};

const Hud: React.FC<{ frame: number; label: string }> = ({ frame, label }) => {
  const pulse = 0.65 + Math.sin(frame / 8) * 0.15;
  return (
    <>
      <div style={{ position: "absolute", top: 58, left: 42, right: 42, display: "flex", justifyContent: "space-between", alignItems: "center", fontFamily: "Arial, sans-serif" }}>
        <div style={{ color: "#9CB6D8", fontSize: 17, fontWeight: 800, letterSpacing: 3 }}>EARTH FILES</div>
        <div style={{ border: "1px solid rgba(255,255,255,.22)", borderRadius: 7, padding: "8px 12px", color: "#D8E8FF", fontSize: 13, letterSpacing: 1.5 }}>SIMULASI 01</div>
      </div>
      <div style={{ position: "absolute", top: 112, left: 42, width: 9, height: 9, borderRadius: 10, background: "#FF557A", opacity: pulse }} />
      <div style={{ position: "absolute", top: 108, left: 60, color: "#FF9BAF", fontSize: 13, fontWeight: 800, letterSpacing: 2 }}>{label}</div>
    </>
  );
};

const ImpactLines: React.FC<{ frame: number }> = ({ frame }) => {
  const progress = interpolate(frame, [255, 290, 390], [0, 1, 0], clamp);
  return (
    <svg width="720" height="1280" viewBox="0 0 720 1280" style={{ position: "absolute", inset: 0, opacity: progress }}>
      {Array.from({ length: 18 }, (_, i) => {
        const angle = (i / 18) * Math.PI * 2;
        const x1 = 360 + Math.cos(angle) * 240;
        const y1 = 570 + Math.sin(angle) * 240;
        const x2 = 360 + Math.cos(angle) * 470;
        const y2 = 570 + Math.sin(angle) * 470;
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#FF557A" strokeWidth={i % 3 === 0 ? 5 : 2} opacity=".8" />;
      })}
      <circle cx="360" cy="570" r={interpolate(frame, [255, 330], [220, 510], clamp)} fill="none" stroke="#FF6685" strokeWidth="5" opacity=".8" />
    </svg>
  );
};

const WindStreaks: React.FC<{ frame: number }> = ({ frame }) => {
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", opacity: .8 }}>
      {Array.from({ length: 13 }, (_, i) => {
        const y = 260 + i * 52;
        const x = ((frame * (12 + (i % 4) * 5) + i * 113) % 1050) - 250;
        return <div key={i} style={{ position: "absolute", left: x, top: y, width: 220 + (i % 3) * 60, height: i % 4 === 0 ? 5 : 2, borderRadius: 5, background: "linear-gradient(90deg, transparent, #9BE7FF, transparent)", opacity: .35 + (i % 3) * .15 }} />;
      })}
    </div>
  );
};

const OceanWaves: React.FC<{ frame: number }> = ({ frame }) => {
  const shift = (frame * 9) % 360;
  return (
    <svg width="720" height="470" viewBox="0 0 720 470" style={{ position: "absolute", bottom: 140, left: 0 }}>
      <path d={`M0 ${170 + Math.sin(frame / 8) * 22} Q180 ${70 + Math.sin(frame / 8) * 30} 360 170 T720 150 L720 470 L0 470Z`} fill="#087DB5" opacity=".75" />
      <path d={`M0 ${220 + Math.sin(frame / 9 + 1) * 25} Q180 ${120 + Math.sin(frame / 9) * 25} 360 220 T720 200 L720 470 L0 470Z`} fill="#13A6D6" opacity=".78" />
      <path d={`M${-shift} 230 Q90 160 180 230 T540 230 T900 230`} fill="none" stroke="#B8F2FF" strokeWidth="9" opacity=".7" />
      <path d={`M${-shift * .6} 280 Q90 220 180 280 T540 280 T900 280`} fill="none" stroke="#D8FAFF" strokeWidth="4" opacity=".55" />
    </svg>
  );
};

const City: React.FC<{ frame: number }> = ({ frame }) => {
  const buildings = [92, 132, 84, 172, 118, 148, 98, 188, 120, 158, 100];
  return (
    <svg width="720" height="420" viewBox="0 0 720 420" style={{ position: "absolute", bottom: 150, left: 0 }}>
      {buildings.map((height, i) => {
        const x = i * 68 - 8;
        return (
          <g key={i}>
            <rect x={x} y={400 - height} width="58" height={height} fill={i % 2 ? "#142B49" : "#1B3A5D"} stroke="#47739B" strokeWidth="2" />
            {Array.from({ length: Math.floor(height / 24) }, (_, row) => (
              <g key={row}>
                <rect x={x + 12} y={414 - height + row * 24} width="8" height="10" fill="#FFD78A" opacity={.4 + ((i + row) % 3) * .2} />
                <rect x={x + 34} y={414 - height + row * 24} width="8" height="10" fill="#FFD78A" opacity={.5} />
              </g>
            ))}
          </g>
        );
      })}
      <path d="M0 400 H720" stroke="#74C7F5" strokeWidth="4" />
      <path d={`M0 360 Q180 ${330 + Math.sin(frame / 8) * 22} 360 360 T720 360`} stroke="#FF6A83" strokeWidth="5" fill="none" opacity=".8" />
    </svg>
  );
};

const StatCard: React.FC<{ frame: number }> = ({ frame }) => {
  const scale = spring({ frame: frame - 585, fps: 30, config: { damping: 13, stiffness: 120 } });
  return (
    <div style={{ position: "absolute", top: 300, left: 92, right: 92, padding: "26px 20px", borderRadius: 18, border: "2px solid rgba(255,255,255,.25)", background: "linear-gradient(135deg, rgba(17,48,84,.92), rgba(7,18,39,.92))", transform: `scale(${Math.max(0, scale)})`, boxShadow: "0 18px 60px rgba(0,0,0,.35)", textAlign: "center" }}>
      <div style={{ color: "#9CB6D8", fontSize: 17, letterSpacing: 3, fontWeight: 800 }}>KECEPATAN ROTASI DI KHATULISTIWA</div>
      <div style={{ color: "#FF6384", fontSize: 66, fontWeight: 1000, lineHeight: 1.2, marginTop: 12 }}>1.670</div>
      <div style={{ color: "#FFFFFF", fontSize: 22, fontWeight: 900, letterSpacing: 2 }}>KM / JAM</div>
      <div style={{ color: "#C5D8F0", fontSize: 14, marginTop: 12 }}>SEKITAR 465 METER PER DETIK</div>
    </div>
  );
};

const Caption: React.FC<{ frame: number }> = ({ frame }) => {
  const cue = CUES.find((item) => frame >= item.start && frame < item.end);
  if (!cue) return null;
  const local = frame - cue.start;
  const enter = spring({ frame: local, fps: 30, config: { damping: 15, stiffness: 150 } });
  const exit = interpolate(frame, [cue.end - 9, cue.end], [1, 0], clamp);
  const renderLine = (line: string) => {
    const words = line.split(" ");
    return words.map((word, index) => {
      const emphasized = cue.accent?.includes(word);
      return <React.Fragment key={index}><span style={{ color: emphasized ? "#FF5D83" : "#FFFFFF" }}>{word}</span>{index < words.length - 1 ? " " : ""}</React.Fragment>;
    });
  };
  return (
    <div style={{ position: "absolute", left: 36, right: 36, bottom: 112, textAlign: "center", fontFamily: "Arial Black, Arial, sans-serif", fontSize: 39, fontWeight: 1000, lineHeight: 1.12, letterSpacing: -1.1, textShadow: "0 4px 0 #101522, 3px 0 0 #101522, -3px 0 0 #101522, 0 -3px 0 #101522, 0 8px 18px rgba(0,0,0,.65)", opacity: Math.min(1, enter) * exit, transform: `translateY(${(1 - enter) * 30}px)` }}>
      <div>{renderLine(cue.line1)}</div>
      {cue.line2 && <div style={{ marginTop: 4 }}>{renderLine(cue.line2)}</div>}
    </div>
  );
};

const SceneTag: React.FC<{ frame: number; text: string }> = ({ frame, text }) => {
  const opacity = interpolate(frame, [0, 15], [0, 1], clamp);
  return <div style={{ position: "absolute", bottom: 54, left: 42, color: "#A7BCD8", fontSize: 12, fontWeight: 800, letterSpacing: 2, opacity }}>{text}</div>;
};

export const EarthStopsRotating: React.FC = () => {
  const frame = useCurrentFrame();
  const hit = interpolate(frame, [255, 262, 280, 300], [1, 1.07, .98, 1], clamp);
  const rotation = frame < 255 ? frame * 1.7 : 255 * 1.7;
  const isImpact = frame >= 255 && frame < 405;
  const isInertia = frame >= 405 && frame < 585;
  const isOcean = frame >= 765 && frame < 930;
  const isDayNight = frame >= 930;
  const zoom = interpolate(frame, [0, 80, 255, 405, 585, 765, 930, 1110, 1350], [0.83, 1, 1.08, .9, .78, .94, .82, 1.05, .9], clamp);
  const label = frame < 255 ? "ROTASI NORMAL" : frame < 405 ? "ROTASI TERHENTI" : "EFEK INERSIA";
  const sceneOpacity = interpolate(frame, [0, 12], [0, 1], clamp);

  return (
    <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 42%, #173B63 0%, #091A31 42%, #030914 100%)", overflow: "hidden", fontFamily: "Arial, sans-serif" }}>
      <EarthStopsRotatingVoiceover />
      <StarField />
      <div style={{ position: "absolute", inset: 0, opacity: .16, backgroundImage: "linear-gradient(rgba(125,185,235,.16) 1px, transparent 1px), linear-gradient(90deg, rgba(125,185,235,.16) 1px, transparent 1px)", backgroundSize: "72px 72px", maskImage: "linear-gradient(transparent, black 18%, black 82%, transparent)" }} />
      <Hud frame={frame} label={label} />

      {frame < 255 && (
        <>
          <div style={{ position: "absolute", top: 210, left: 0, right: 0, textAlign: "center", color: "#B9D8F4", fontSize: 17, fontWeight: 800, letterSpacing: 4 }}>PLANET BUMI • 23,5° KEMIRINGAN</div>
          <Earth frame={frame} rotation={rotation} scale={zoom} y={590} />
          <div style={{ position: "absolute", top: 930, left: 80, right: 80, height: 3, background: "linear-gradient(90deg, transparent, #4CC8FF, transparent)" }} />
          <div style={{ position: "absolute", top: 954, left: 0, right: 0, textAlign: "center", color: "#84BCEB", fontSize: 15, letterSpacing: 3 }}>1 PUTARAN ≈ 24 JAM</div>
        </>
      )}

      {isImpact && (
        <>
          <div style={{ position: "absolute", top: 245, left: 0, right: 0, textAlign: "center", color: "#FF7892", fontSize: 19, fontWeight: 900, letterSpacing: 4 }}>SUDDEN STOP EVENT</div>
          <Earth frame={frame} rotation={rotation} scale={hit * .92} y={600} stopped />
          <div style={{ position: "absolute", top: 940, left: 80, right: 80, textAlign: "center", color: "#FFE3E9", fontSize: 18, fontWeight: 900, letterSpacing: 2 }}>BUMI BERHENTI — BENDA DI ATASNYA TIDAK</div>
        </>
      )}

      {isInertia && (
        <>
          <WindStreaks frame={frame} />
          <Earth frame={frame} rotation={rotation} scale={.7} x={360} y={500} />
          <City frame={frame} />
          <div style={{ position: "absolute", top: 235, left: 44, right: 44, textAlign: "center", color: "#C5E9FF", fontSize: 18, fontWeight: 900, letterSpacing: 2 }}>UDARA DAN OBJEK TERUS MELAJU</div>
          <div style={{ position: "absolute", top: 820, left: 70, right: 70, textAlign: "center", padding: 16, background: "rgba(255,82,119,.13)", border: "1px solid rgba(255,100,135,.45)", borderRadius: 12, color: "#FF9DB2", fontSize: 17, fontWeight: 900, letterSpacing: 2 }}>INERSIA: GERAK TIDAK HILANG SEKETIKA</div>
        </>
      )}

      {frame >= 585 && frame < 765 && (
        <>
          <Earth frame={frame} rotation={rotation} scale={.8} y={560} />
          <StatCard frame={frame} />
          <div style={{ position: "absolute", top: 825, left: 60, right: 60, textAlign: "center", color: "#C5D8F0", fontSize: 17, fontWeight: 800, letterSpacing: 2 }}>KECEPATAN LINEAR AKIBAT ROTASI BUMI</div>
        </>
      )}

      {isOcean && (
        <>
          <div style={{ position: "absolute", top: 220, left: 40, right: 40, textAlign: "center", color: "#C5E9FF", fontSize: 18, fontWeight: 900, letterSpacing: 2 }}>AIR MEMPERTAHANKAN MOMENTUMNYA</div>
          <Earth frame={frame} rotation={rotation} scale={.52} y={430} />
          <OceanWaves frame={frame} />
          <div style={{ position: "absolute", top: 790, left: 60, right: 60, textAlign: "center", color: "#FFFFFF", fontSize: 16, fontWeight: 900, letterSpacing: 2, textShadow: "0 3px 8px #001326" }}>ARUS DAN GELOMBANG EKSTREM MENGANCAM DARATAN</div>
        </>
      )}

      {isDayNight && (
        <>
          <Earth frame={frame} rotation={rotation} scale={1.03} y={570} />
          <div style={{ position: "absolute", left: 0, right: 0, top: 885, display: "flex", justifyContent: "space-evenly" }}>
            <div style={{ width: 250, padding: "18px 10px", borderRadius: 12, background: "rgba(255,177,87,.15)", border: "1px solid rgba(255,190,110,.4)", textAlign: "center" }}>
              <div style={{ color: "#FFC477", fontSize: 22, fontWeight: 1000 }}>SIANG</div>
              <div style={{ color: "#E7D8C6", fontSize: 13, marginTop: 5 }}>BISA BERLANGSUNG BERBULAN-BULAN</div>
            </div>
            <div style={{ width: 250, padding: "18px 10px", borderRadius: 12, background: "rgba(112,151,255,.12)", border: "1px solid rgba(130,170,255,.4)", textAlign: "center" }}>
              <div style={{ color: "#A9C4FF", fontSize: 22, fontWeight: 1000 }}>MALAM</div>
              <div style={{ color: "#D0DBF3", fontSize: 13, marginTop: 5 }}>BISA BERLANGSUNG BERBULAN-BULAN</div>
            </div>
          </div>
          <div style={{ position: "absolute", top: 1080, left: 55, right: 55, color: "#9CB6D8", textAlign: "center", fontSize: 13, letterSpacing: 1.5 }}>BUMI TETAP MENGORBIT MATAHARI</div>
        </>
      )}

      <ImpactLines frame={frame} />
      <Caption frame={frame} />
      <SceneTag frame={frame} text={frame < 255 ? "ROTASI BUMI • 1.670 KM/JAM DI KHATULISTIWA" : "EKSPERIMEN PIKIRAN • ASUMSI BERHENTI MENDADAK"} />
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 8, background: "rgba(255,255,255,.08)" }}>
        <div style={{ height: "100%", width: `${(frame / EARTH_STOPS_ROTATING_DURATION) * 100}%`, background: "linear-gradient(90deg, #36BDF8, #FF5D83)" }} />
      </div>
      <AbsoluteFill style={{ pointerEvents: "none", opacity: sceneOpacity, boxShadow: "inset 0 0 90px rgba(0,0,0,.3)" }} />
    </AbsoluteFill>
  );
};
