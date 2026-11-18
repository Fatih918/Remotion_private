import { Audio } from "@remotion/media";
import {
  AbsoluteFill,
  Img,
  OffthreadVideo,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
} from "remotion";
import type { CSSProperties } from "react";
import type { MarketingVideoProps } from "../schemas/marketing";
import type { SubtitleCue } from "../features/subtitles/contracts";

const FPS = 30;
const DEFAULT_SECTION_DURATIONS = {
  hook: 5 * FPS,
  problem: 10 * FPS,
  solution: 12 * FPS,
  benefits: 10 * FPS,
  callToAction: 8 * FPS,
} as const;

const DEFAULT_TOTAL_FRAMES = Object.values(DEFAULT_SECTION_DURATIONS).reduce(
  (total, duration) => total + duration,
  0,
);

const slideStyle = (
  backgroundColor: string,
  textColor: string,
): CSSProperties => ({
  backgroundColor,
  color: textColor,
  alignItems: "center",
  justifyContent: "center",
  padding: 72,
  fontFamily: "Arial, Helvetica, sans-serif",
  textAlign: "center",
});

const eyebrowStyle: CSSProperties = {
  fontSize: 25,
  fontWeight: 700,
  letterSpacing: 5,
  textTransform: "uppercase",
  marginBottom: 34,
};

const headingStyle: CSSProperties = {
  fontSize: 76,
  fontWeight: 800,
  lineHeight: 1.08,
  maxWidth: 950,
  margin: 0,
};

const bodyStyle: CSSProperties = {
  fontSize: 34,
  lineHeight: 1.35,
  maxWidth: 900,
  marginTop: 32,
};

type SlideProps = {
  brandName: string;
  eyebrow: string;
  heading: string;
  body?: string;
  backgroundColor: string;
  textColor: string;
  accentColor: string;
  footer?: string;
  visual?: { src: string; kind: "image" | "video" };
};

const Slide = ({
  brandName,
  eyebrow,
  heading,
  body,
  backgroundColor,
  textColor,
  accentColor,
  footer,
  visual,
}: SlideProps) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 12, 24], [0, 1, 1], {
    extrapolateRight: "clamp",
  });
  const translateY = interpolate(frame, [0, 18], [35, 0], {
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        ...slideStyle(backgroundColor, textColor),
        backgroundColor: visual ? "transparent" : backgroundColor,
        opacity,
        transform: `translateY(${translateY}px)`,
      }}
    >
      {visual ? (
        <AbsoluteFill style={{ zIndex: 0 }}>
          {visual.kind === "image" ? (
            <Img src={staticFile(visual.src)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          ) : (
            <OffthreadVideo src={staticFile(visual.src)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          )}
          <AbsoluteFill style={{ backgroundColor: "rgba(0, 0, 0, 0.58)" }} />
        </AbsoluteFill>
      ) : null}
      <div style={{ ...eyebrowStyle, color: accentColor, position: "relative", zIndex: 1 }}>{eyebrow}</div>
      <h1 style={{ ...headingStyle, position: "relative", zIndex: 1 }}>{heading}</h1>
      {body ? <p style={{ ...bodyStyle, position: "relative", zIndex: 1 }}>{body}</p> : null}
      <div
        style={{
          position: "absolute",
          zIndex: 1,
          bottom: 48,
          left: 60,
          right: 60,
          display: "flex",
          justifyContent: "space-between",
          fontSize: 22,
          opacity: 0.72,
        }}
      >
        <span>{brandName}</span>
        {footer ? <span>{footer}</span> : <span>Discover more</span>}
      </div>
    </AbsoluteFill>
  );
};

const SubtitleOverlay = ({ cues }: { cues: SubtitleCue[] }) => {
  const frame = useCurrentFrame();
  const activeCue = cues.find(
    (cue) => frame >= cue.startFrame && frame < cue.endFrame,
  );

  if (!activeCue) return null;

  return (
    <AbsoluteFill
      style={{
        justifyContent: "flex-end",
        alignItems: "center",
        padding: "0 42px 145px",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          maxWidth: "100%",
          padding: "12px 22px",
          borderRadius: 12,
          backgroundColor: "rgba(0, 0, 0, 0.78)",
          color: "#FFFFFF",
          fontSize: 34,
          fontWeight: 700,
          lineHeight: 1.25,
          textAlign: "center",
          textShadow: "0 2px 4px rgba(0, 0, 0, 0.5)",
        }}
      >
        {activeCue.text}
      </div>
    </AbsoluteFill>
  );
};

export const MarketingVideo = (props: MarketingVideoProps) => {
  const {
    brandName,
    productName,
    hook,
    problem,
    solution,
    benefits,
    callToAction,
    price,
    accentColor,
    backgroundColor,
    textColor,
    voiceover,
    subtitles,
    visuals,
    voiceoverDurationsInFrames,
  } = props;

  const durations = {
    hook: voiceoverDurationsInFrames?.hook ?? DEFAULT_SECTION_DURATIONS.hook,
    problem:
      voiceoverDurationsInFrames?.problem ??
      DEFAULT_SECTION_DURATIONS.problem,
    solution:
      voiceoverDurationsInFrames?.solution ??
      DEFAULT_SECTION_DURATIONS.solution,
    benefits:
      voiceoverDurationsInFrames?.benefits ??
      DEFAULT_SECTION_DURATIONS.benefits,
    callToAction:
      voiceoverDurationsInFrames?.callToAction ??
      DEFAULT_SECTION_DURATIONS.callToAction,
  };

  const problemStart = durations.hook;
  const solutionStart = problemStart + durations.problem;
  const benefitsStart = solutionStart + durations.solution;
  const callToActionStart = benefitsStart + durations.benefits;

  return (
    <AbsoluteFill style={{ backgroundColor }}>
      <Sequence durationInFrames={durations.hook}>
        <Slide
          brandName={brandName}
          eyebrow={productName}
          heading={hook}
          visual={visuals?.hook}
          backgroundColor={backgroundColor}
          textColor={textColor}
          accentColor={accentColor}
        />
        {voiceover?.hook ? (
          <Audio src={staticFile(voiceover.hook)} />
        ) : null}
        <SubtitleOverlay cues={subtitles?.hook ?? []} />
      </Sequence>
      <Sequence from={problemStart} durationInFrames={durations.problem}>
        <Slide
          brandName={brandName}
          eyebrow="The problem"
          heading={problem}
          visual={visuals?.problem}
          backgroundColor={backgroundColor}
          textColor={textColor}
          accentColor={accentColor}
        />
        {voiceover?.problem ? (
          <Audio src={staticFile(voiceover.problem)} />
        ) : null}
        <SubtitleOverlay cues={subtitles?.problem ?? []} />
      </Sequence>
      <Sequence from={solutionStart} durationInFrames={durations.solution}>
        <Slide
          brandName={brandName}
          eyebrow="Meet the solution"
          heading={productName}
          visual={visuals?.solution}
          body={solution}
          backgroundColor={backgroundColor}
          textColor={textColor}
          accentColor={accentColor}
        />
        {voiceover?.solution ? (
          <Audio src={staticFile(voiceover.solution)} />
        ) : null}
        <SubtitleOverlay cues={subtitles?.solution ?? []} />
      </Sequence>
      <Sequence from={benefitsStart} durationInFrames={durations.benefits}>
        <Slide
          brandName={brandName}
          eyebrow="Why choose us"
          heading={benefits.join("  •  ")}
          visual={visuals?.benefits}
          body={price ? `Available now — ${price}` : undefined}
          backgroundColor={backgroundColor}
          textColor={textColor}
          accentColor={accentColor}
        />
        {voiceover?.benefits ? (
          <Audio src={staticFile(voiceover.benefits)} />
        ) : null}
        <SubtitleOverlay cues={subtitles?.benefits ?? []} />
      </Sequence>
      <Sequence
        from={callToActionStart}
        durationInFrames={durations.callToAction}
      >
        <Slide
          brandName={brandName}
          eyebrow="Take action"
          heading={callToAction}
          visual={visuals?.callToAction}
          body={productName}
          backgroundColor={accentColor}
          textColor={backgroundColor}
          accentColor={textColor}
          footer={brandName}
        />
        {voiceover?.callToAction ? (
          <Audio src={staticFile(voiceover.callToAction)} />
        ) : null}
        <SubtitleOverlay cues={subtitles?.callToAction ?? []} />
      </Sequence>
    </AbsoluteFill>
  );
};

export const MARKETING_VIDEO_DURATION_IN_FRAMES = DEFAULT_TOTAL_FRAMES;
