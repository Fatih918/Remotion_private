import {
  AbsoluteFill,
  Sequence,
  interpolate,
  useCurrentFrame,
} from "remotion";
import type { CSSProperties } from "react";
import type { MarketingVideoProps } from "../schemas/marketing";

const FPS = 30;
const SECTIONS = {
  hook: 5 * FPS,
  problem: 10 * FPS,
  solution: 12 * FPS,
  benefits: 10 * FPS,
  cta: 8 * FPS,
} as const;

const TOTAL_FRAMES = Object.values(SECTIONS).reduce(
  (total, duration) => total + duration,
  0,
);

const slideStyle = (
  backgroundColor: string,
  textColor: string,
  accentColor: string,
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
        ...slideStyle(backgroundColor, textColor, accentColor),
        opacity,
        transform: `translateY(${translateY}px)`,
      }}
    >
      <div style={{ ...eyebrowStyle, color: accentColor }}>{eyebrow}</div>
      <h1 style={headingStyle}>{heading}</h1>
      {body ? <p style={bodyStyle}>{body}</p> : null}
      <div
        style={{
          position: "absolute",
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
  } = props;

  const problemStart = SECTIONS.hook;
  const solutionStart = problemStart + SECTIONS.problem;
  const benefitsStart = solutionStart + SECTIONS.solution;
  const ctaStart = benefitsStart + SECTIONS.benefits;

  return (
    <AbsoluteFill style={{ backgroundColor }}>
      <Sequence from={0} durationInFrames={SECTIONS.hook}>
        <Slide
          brandName={brandName}
          eyebrow={productName}
          heading={hook}
          backgroundColor={backgroundColor}
          textColor={textColor}
          accentColor={accentColor}
        />
      </Sequence>
      <Sequence from={problemStart} durationInFrames={SECTIONS.problem}>
        <Slide
          brandName={brandName}
          eyebrow="The problem"
          heading={problem}
          backgroundColor={backgroundColor}
          textColor={textColor}
          accentColor={accentColor}
        />
      </Sequence>
      <Sequence from={solutionStart} durationInFrames={SECTIONS.solution}>
        <Slide
          brandName={brandName}
          eyebrow="Meet the solution"
          heading={productName}
          body={solution}
          backgroundColor={backgroundColor}
          textColor={textColor}
          accentColor={accentColor}
        />
      </Sequence>
      <Sequence from={benefitsStart} durationInFrames={SECTIONS.benefits}>
        <Slide
          brandName={brandName}
          eyebrow="Why choose us"
          heading={benefits.join("  •  ")}
          body={price ? `Available now — ${price}` : undefined}
          backgroundColor={backgroundColor}
          textColor={textColor}
          accentColor={accentColor}
        />
      </Sequence>
      <Sequence from={ctaStart} durationInFrames={SECTIONS.cta}>
        <Slide
          brandName={brandName}
          eyebrow="Take action"
          heading={callToAction}
          body={productName}
          backgroundColor={accentColor}
          textColor={backgroundColor}
          accentColor={textColor}
          footer={brandName}
        />
      </Sequence>
    </AbsoluteFill>
  );
};

export const MARKETING_VIDEO_DURATION_IN_FRAMES = TOTAL_FRAMES;
