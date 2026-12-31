import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";

export const NOX_DRAGON_RIG_FPS = 30;
export const NOX_DRAGON_RIG_DURATION = 180;

const INK = "#171318";
const PAPER = "#d8c9a7";
const RED = "#7f2730";
const GOLD = "#b28b50";

const hatchLines = Array.from({ length: 18 }, (_, index) => {
  const x = 245 + index * 15;
  return <path key={index} d={`M ${x} 180 l 105 170`} stroke={INK} strokeWidth="3" opacity=".62" />;
});

const pivot = (x: number, y: number, angle: number) =>
  `translate(${x} ${y}) rotate(${angle}) translate(-${x} -${y})`;

const DragonArtwork: React.FC<{ frame: number }> = ({ frame }) => {
  const cycle = (frame / NOX_DRAGON_RIG_FPS) * Math.PI * 2 * 1.35;
  const farWing = -18 + Math.sin(cycle + Math.PI) * 24;
  const nearWing = 12 + Math.sin(cycle) * 29;
  const tail = Math.sin(cycle - 0.8) * 13;
  const bodyBob = Math.sin(cycle * 2) * 7;
  const headNod = Math.sin(cycle * 2 + 0.5) * 2.5;

  return (
    <svg viewBox="0 0 1000 720" width="100%" height="100%" role="img" aria-label="Engraving-style dragon flight rig prototype">
      <defs>
        <clipPath id="nox-dragon-near-wing-clip">
          <path d="M430 340 C390 255 315 155 205 95 C245 190 250 265 295 330 C340 390 385 410 430 400Z" />
        </clipPath>
        <clipPath id="nox-dragon-far-wing-clip">
          <path d="M465 325 C505 220 585 135 710 95 C670 195 665 260 600 330 C550 375 505 390 465 385Z" />
        </clipPath>
      </defs>

      {/* Far wing: behind the torso; shoulder pivot at (465, 325). */}
      <g transform={pivot(465, 325, farWing)}>
        <path d="M465 325 C505 220 585 135 710 95 C670 195 665 260 600 330 C550 375 505 390 465 385Z"
          fill={PAPER} stroke={INK} strokeWidth="12" strokeLinejoin="round" />
        <path d="M465 325 L710 95 M465 325 L670 195 M465 325 L625 275 M465 325 L575 340"
          fill="none" stroke={INK} strokeWidth="8" />
        <g clipPath="url(#nox-dragon-far-wing-clip)">{hatchLines}</g>
        <path d="M465 325 C505 220 585 135 710 95" fill="none" stroke={RED} strokeWidth="5" />
      </g>

      {/* Tail has its own root pivot and follows the torso with a delay. */}
      <g transform={pivot(280, 415, tail)}>
        <path d="M330 390 C260 405 205 470 130 500 C180 520 225 500 265 470 C205 545 155 570 95 570 C190 600 300 520 360 445Z"
          fill={PAPER} stroke={INK} strokeWidth="13" strokeLinejoin="round" />
        <path d="M155 510 L105 570 L190 550 L220 490" fill="none" stroke={INK} strokeWidth="7" />
        <path d="M185 480 L225 505 M225 455 L260 482 M260 430 L290 455" stroke={INK} strokeWidth="5" />
      </g>

      {/* Body group: bob is applied as a parent transform to keep joints connected. */}
      <g transform={`translate(0 ${bodyBob})`}>
        <path d="M300 380 C350 300 470 285 565 330 C630 360 670 415 620 460 C550 515 405 500 325 445Z"
          fill={PAPER} stroke={INK} strokeWidth="15" strokeLinejoin="round" />
        <path d="M350 405 C420 375 510 375 600 420 M365 438 C445 415 520 425 585 450"
          fill="none" stroke={INK} strokeWidth="5" opacity=".9" />
        <path d="M380 350 l 18 28 M425 330 l 18 31 M470 325 l 18 30 M515 335 l 18 30 M555 355 l 18 28"
          fill="none" stroke={INK} strokeWidth="8" />

        {/* Rear leg */}
        <g transform={pivot(390, 450, Math.sin(cycle + 1) * 8)}>
          <path d="M390 435 C365 475 355 510 330 535 L355 550 L405 500 L435 455Z"
            fill={PAPER} stroke={INK} strokeWidth="11" />
          <path d="M330 535 l -24 22 48 4 15 -15" fill={PAPER} stroke={INK} strokeWidth="8" />
        </g>
        {/* Front leg */}
        <g transform={pivot(565, 445, Math.sin(cycle + 2) * 9)}>
          <path d="M560 430 C545 475 555 510 590 530 L620 515 L600 475 L610 445Z"
            fill={PAPER} stroke={INK} strokeWidth="11" />
          <path d="M590 530 l 0 22 48 -5 -18 -32" fill={PAPER} stroke={INK} strokeWidth="8" />
        </g>

        {/* Neck and head */}
        <path d="M560 365 C610 330 640 275 690 260 L745 300 C710 350 675 390 620 415Z"
          fill={PAPER} stroke={INK} strokeWidth="14" />
        <g transform={`translate(0 ${headNod})`}>
          <path d="M680 270 C710 220 780 215 835 250 L900 285 L865 325 L790 335 L735 310Z"
            fill={PAPER} stroke={INK} strokeWidth="14" strokeLinejoin="round" />
          <path d="M740 245 L720 195 L775 225 M800 238 L815 185 L840 245"
            fill={PAPER} stroke={INK} strokeWidth="9" strokeLinejoin="round" />
          <path d="M835 275 L895 285 L865 300 L820 295Z" fill={RED} stroke={INK} strokeWidth="7" />
          <circle cx="810" cy="265" r="8" fill={RED} stroke={INK} strokeWidth="3" />
          <path d="M750 310 l 32 15 M775 300 l 35 17 M800 295 l 34 16" stroke={INK} strokeWidth="4" />
        </g>
      </g>

      {/* Near wing: rendered above the torso with a separate shoulder pivot. */}
      <g transform={pivot(430, 340, nearWing)}>
        <path d="M430 340 C390 255 315 155 205 95 C245 190 250 265 295 330 C340 390 385 410 430 400Z"
          fill={PAPER} stroke={INK} strokeWidth="13" strokeLinejoin="round" />
        <path d="M430 340 L205 95 M430 340 L250 190 M430 340 L275 270 M430 340 L330 350"
          fill="none" stroke={INK} strokeWidth="8" />
        <g clipPath="url(#nox-dragon-near-wing-clip)">
          {Array.from({ length: 16 }, (_, index) => (
            <path key={index} d={`M${210 + index * 12} 135 l 100 180`} stroke={INK} strokeWidth="3" opacity=".65" />
          ))}
        </g>
        <path d="M430 340 C390 255 315 155 205 95" fill="none" stroke={RED} strokeWidth="5" />
      </g>

      {/* Engraved scale accents */}
      <g fill="none" stroke={INK} strokeWidth="4" opacity=".8">
        {Array.from({ length: 8 }, (_, index) => (
          <path key={index} d={`M${395 + index * 22} 390 q 10 18 20 0`} />
        ))}
      </g>
    </svg>
  );
};

export const NoxDragonRigPrototype: React.FC = () => {
  const frame = useCurrentFrame();
  const progress = frame / NOX_DRAGON_RIG_DURATION;
  const cameraScale = 1 + Math.sin(progress * Math.PI) * 0.035;
  const cameraX = Math.sin(frame / 38) * 9;

  return (
    <AbsoluteFill style={{ backgroundColor: "#e7dcc2", overflow: "hidden" }}>
      <AbsoluteFill style={{
        opacity: 0.16,
        backgroundImage: "repeating-linear-gradient(0deg, transparent 0 5px, rgba(30,20,16,.22) 6px, transparent 7px 12px)",
      }} />
      <div style={{
        position: "absolute",
        inset: "10% 3%",
        transform: `translateX(${cameraX}px) scale(${cameraScale})`,
      }}>
        <DragonArtwork frame={frame} />
      </div>
      <div style={{
        position: "absolute",
        bottom: 72,
        width: "100%",
        textAlign: "center",
        color: "#32251e",
        fontFamily: "Georgia, serif",
        fontSize: 20,
        letterSpacing: 5,
      }}>
        NOX AETERNA · FLIGHT RIG STUDY
      </div>
    </AbsoluteFill>
  );
};
