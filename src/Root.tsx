import { Input, ALL_FORMATS, UrlSource } from "mediabunny";
import {
  Composition,
  Folder,
  staticFile,
} from "remotion";
import type { CalculateMetadataFunction } from "remotion";
import { HelloWorld } from "./HelloWorld";
import { Logo } from "./HelloWorld/Logo";
import { Title } from "./HelloWorld/Title";
import {
  MARKETING_VIDEO_DURATION_IN_FRAMES,
  MarketingVideo,
} from "./compositions/MarketingVideo";
import type { MarketingVideoProps } from "./schemas/marketing";
import { EARTH_STOPS_ROTATING_DURATION, EARTH_STOPS_ROTATING_FPS, EarthStopsRotating } from "./compositions/EarthStopsRotating";
import { KING_QUEEN_DURATION, KingQueenMusicVideo } from "./compositions/KingQueenMusicVideo";
import { FLAT_EARTH_DURATION, FLAT_EARTH_FPS, FlatEarthWhatIf } from "./compositions/FlatEarthWhatIf";
import { NOX_AETERNA_DURATION, NOX_AETERNA_FPS, NoxAeterna } from "./compositions/NoxAeterna";
import { NOX_DRAGON_RIG_DURATION, NOX_DRAGON_RIG_FPS, NoxDragonRigPrototype } from "./compositions/NoxDragonRigPrototype";

const VOICEOVER_FPS = 30;

const getAudioDuration = async (publicPath: string): Promise<number> => {
  const input = new Input({
    formats: ALL_FORMATS,
    source: new UrlSource(staticFile(publicPath)),
  });

  try {
    const duration = await input.computeDuration();

    if (!Number.isFinite(duration) || duration <= 0) {
      throw new Error(`Invalid voice-over duration for ${publicPath}.`);
    }

    return duration;
  } finally {
    input.dispose();
  }
};

const calculateMarketingVideoMetadata: CalculateMetadataFunction<
  MarketingVideoProps
> = async ({ props }) => {
  if (!props.voiceover) {
    return {
      durationInFrames: MARKETING_VIDEO_DURATION_IN_FRAMES,
    };
  }

  const [hook, problem, solution, benefits, callToAction] = await Promise.all([
    getAudioDuration(props.voiceover.hook),
    getAudioDuration(props.voiceover.problem),
    getAudioDuration(props.voiceover.solution),
    getAudioDuration(props.voiceover.benefits),
    getAudioDuration(props.voiceover.callToAction),
  ]);

  const voiceoverDurationsInFrames = {
    hook: Math.ceil(hook * VOICEOVER_FPS),
    problem: Math.ceil(problem * VOICEOVER_FPS),
    solution: Math.ceil(solution * VOICEOVER_FPS),
    benefits: Math.ceil(benefits * VOICEOVER_FPS),
    callToAction: Math.ceil(callToAction * VOICEOVER_FPS),
  };

  const durationInFrames = Object.values(
    voiceoverDurationsInFrames,
  ).reduce((total, duration) => total + duration, 0);

  return {
    durationInFrames,
    props: {
      ...props,
      voiceoverDurationsInFrames,
    },
  };
};

// Each <Composition> is an entry in the sidebar!

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="MarketingVideo"
        component={MarketingVideo}
        durationInFrames={MARKETING_VIDEO_DURATION_IN_FRAMES}
        fps={VOICEOVER_FPS}
        width={720}
        height={1280}
        calculateMetadata={calculateMarketingVideoMetadata}
        defaultProps={{
          brandName: "Your Brand",
          productName: "Your Product",
          hook: "Make your next move count.",
          problem: "Your customers need a better way to solve this problem.",
          solution: "A simple solution designed to make everyday work easier.",
          benefits: ["Fast to use", "Easy to understand", "Built for your needs"],
          callToAction: "Get started today",
          price: "Rp99.000",
          accentColor: "#F97316",
          backgroundColor: "#111827",
          textColor: "#FFFFFF",
        }}
      />
      <Composition
        id="EarthStopsRotating"
        component={EarthStopsRotating}
        durationInFrames={EARTH_STOPS_ROTATING_DURATION}
        fps={EARTH_STOPS_ROTATING_FPS}
        width={720}
        height={1280}
      />
      <Composition
        id="FlatEarthWhatIf"
        component={FlatEarthWhatIf}
        durationInFrames={FLAT_EARTH_DURATION}
        fps={FLAT_EARTH_FPS}
        width={720}
        height={1280}
      />
      <Composition
        id="KingQueenMusicVideo"
        component={KingQueenMusicVideo}
        durationInFrames={KING_QUEEN_DURATION}
        fps={30}
        width={1920}
        height={1080}
      />
      <Composition
        id="NoxDragonRigPrototype"
        component={NoxDragonRigPrototype}
        durationInFrames={NOX_DRAGON_RIG_DURATION}
        fps={NOX_DRAGON_RIG_FPS}
        width={1080}
        height={1920}
      />
      <Composition
        id="NoxAeterna"
        component={NoxAeterna}
        durationInFrames={NOX_AETERNA_DURATION}
        fps={NOX_AETERNA_FPS}
        width={1080}
        height={1920}
      />
      <Folder name="Elements">
        <Composition
          id="Logo"
          component={Logo}
          durationInFrames={150}
          fps={30}
          width={1920}
          height={1080}
          defaultProps={{
            logoColor1: "#91EAE4",
            logoColor2: "#86A8E7",
          }}
        />
        <Composition
          id="Title"
          component={Title}
          durationInFrames={115}
          fps={30}
          width={1920}
          height={1080}
          defaultProps={{
            titleText: "Welcome to Remotion",
            titleColor: "#000000",
          }}
        />
      </Folder>
      <Composition
        // You can take the "id" to render a video:
        // bunx remotion render HelloWorld
        id="HelloWorld"
        component={HelloWorld}
        durationInFrames={150}
        fps={30}
        width={1920}
        height={1080}
        // You can override these props for each render:
        // https://www.remotion.dev/docs/parametrized-rendering
        defaultProps={{
          titleText: "Welcome to Remotion",
          titleColor: "#000000",
        }}
      />
    </>
  );
};
