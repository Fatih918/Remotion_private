# Nox Aeterna — Asset Audit (M1)

Audit date: 2026-12-31  
Target branch: `feat/nox-aeterna-dark-medieval-new-year`  
Scope: existing medieval SVG assets intended for the engraving-style 2D animation.

## Executive decision

**Dragon.svg is usable as a visual reference / static illustration, but it is not rig-ready as committed.** Do not animate its 36 paths as if they were 36 body parts. The file has no semantic layer names, no per-part groups, and one path contains the overwhelming majority of the path data. The asset needs semantic reconstruction or a replacement layered source before articulated flight animation.

## Inspected assets

| Asset | ViewBox | Size | Paths | Groups | Finding |
|---|---|---:|---:|---:|---|
| `Dragon.svg` | `0 0 1224.6 1655.6` | 171,856 bytes | 36 | 1 | 36 paths, but no semantic IDs/labels. First path is ~163 KB of path data (about 95% of the SVG file); remaining paths are mostly small details. Not enough evidence to map paths to head/body/wings/tail safely. |
| `Castel.svg` | `0 0 3560 2046.779` | 3,066,878 bytes | 6,515 | 1 | Very detailed but effectively one large group with thousands of paths. Too heavy and unstructured for direct scene-layer animation. Use as a source/reference, then simplify and split into depth layers. |
| `Book.svg` | `0 0 628.125 392.8125` | 55,273 bytes | 1 | 0 | Single compound path. Suitable as a static illustration or for whole-object transforms; not suitable for independent cover/page animation without reconstruction. |

Blob SHAs at audit time:

- Dragon: `a9a532e0519708bf33866b81b6a7b4aa0a355683`
- Castel: `0bfe6efab0c334339bad6e06245854bbb315904a`
- Book: `f1298c107963d608d0687ce910b5b0a7646d810a`

## Dragon.svg — detailed structural findings

- Root viewBox: `0 0 1224.6 1655.6`.
- One top-level `<g>`; 36 `<path>` elements.
- Only meaningful SVG ID found: `Layer_1`.
- No `inkscape:label`, `aria-label`, or semantic names for body parts.
- The first path's `d` attribute is approximately 163 KB; all 35 other path-data strings are comparatively small (mostly under 1.3 KB each).
- Paths are not independently identified as head, torso, left/right wing, legs, or tail.

**Important limitation:** path count is not equivalent to rig-part count. A compound silhouette can contain many subpaths and still be a single inseparable character shape. Without a rendered geometry inspection and manual semantic mapping, assigning transforms to individual paths would be guesswork and could tear the illustration apart.

## Recommended asset decision

### Dragon
1. Preserve the committed original unchanged as the visual reference.
2. Inspect/render it at target composition scale.
3. If the main silhouette combines multiple body regions, redraw or manually segment it into named layers:
   - `dragon-body`
   - `dragon-head`
   - `dragon-wing-near`
   - `dragon-wing-far`
   - `dragon-tail`
   - `dragon-front-legs`
   - `dragon-rear-legs`
   - optional neck spikes / horns / eye details
4. Add explicit pivots and overlap/occlusion rules. Wings need shoulder pivots and separate near/far timing.
5. Build a small flight-cycle prototype before committing to full scene animation.

### Castle
- Do not mount all 6,515 paths as independently animated DOM nodes.
- Produce three to five flattened/optimized layers: distant skyline, rear towers, main walls/towers, foreground battlements, and optional fire-damage masks.
- Keep fire, smoke, and embers as separate lightweight animated layers.

### Book
- Reconstruct as separate cover, page stack, current page, next page, and flame mask layers.
- Use a small page-turn sequence with perspective-like skew/scale and a page shadow; do not rotate the single compound path as a substitute for page turning.

## M2 implementation acceptance criteria

- Dragon has named semantic layers; no animation code depends on opaque numeric path indexes.
- Each moving part has a documented pivot in the asset manifest.
- Wing flap can loop deterministically from the Remotion frame.
- Body bob and tail follow-through are synchronized with the wing cycle.
- A still frame at several phases (upstroke, midstroke, downstroke) shows no visible gaps at joints.
- The original source asset remains preserved.
- Any derived assets are optimized for render performance and use the same engraving line language.

## Rendering architecture constraints

- Remotion remains the authoritative clock.
- Anime.js timelines must be seeked from the current Remotion frame; no wall-clock autoplay.
- Avoid thousands of SVG DOM nodes for the castle. Prefer optimized layer assets.
- Keep render concurrency conservative for the project's 8 GB RAM development machine.

## Status

- M1 structural audit: **complete**.
- Dragon rig: **blocked pending semantic segmentation / replacement layered artwork**.
- Castle and book animation assets: **require layered derivatives**.
- No claim is made that the existing SVGs have been visually validated at final render size; this audit is structural, not a visual QA sign-off.
