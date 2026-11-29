import { Easing } from "remotion";

export const flatEarthTheme = {
  colors: {
    bg: "#070B16",
    bgAlt: "#111B2D",
    surface: "#17263D",
    primary: "#45D6C5",
    accent: "#F5A65B",
    warning: "#FF637D",
    text: "#F4F7FC",
    muted: "#9BAAC0",
    dim: "#60728D",
    ocean: "#174C78",
    oceanDeep: "#061329",
    oceanMid: "#4C9BB7",
    ice: "#65D9EA",
    mapLine: "#C4F3FF",
    highlight: "#D7F5FF",
    landDark: "#3C8E79",
    landLight: "#63B99A",
    landAlt: "#6BBE9A",
    deep: "#07162D",
    shadow: "#020817",
    land: "#4E9B83",
    star: "#C9D9F2",
    glow: "rgba(69,214,197,0.38)",
  },
  fonts: {
    display: "Arial Black, Arial, sans-serif",
    body: "Arial, sans-serif",
    mono: "Consolas, monospace",
  },
  ease: {
    out: Easing.bezier(0.16, 1, 0.3, 1),
    inOut: Easing.bezier(0.83, 0, 0.17, 1),
    in: Easing.bezier(0.7, 0, 0.84, 0),
  },
  spring: {
    snappy: { damping: 14, stiffness: 160, mass: 0.6 },
    smooth: { damping: 20, stiffness: 90, mass: 1 },
    bouncy: { damping: 11, stiffness: 170, mass: 0.7 },
  },
} as const;
