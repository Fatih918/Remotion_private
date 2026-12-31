# Nox Aeterna — Original Dragon Artwork Preservation (M2)

## Visual inspection result

The supplied `Dragon.svg` was rendered against a white background and visually inspected.

**The source is a coiled, serpentine East Asian-style dragon, not a western winged dragon.** It has a long scaled body, a horned/maned head facing right, whiskers, and four clawed legs. There are no wings in this artwork. The previous idea of near/far wing rigs is therefore invalid for this asset.

The original silhouette, proportions, face, whiskers, mane, legs, and cross-hatched engraving are the design reference. Do not substitute a generic dragon or add wings.

## Source asset facts

- ViewBox: `0 0 1224.6 1655.6`
- 36 path elements inside one group.
- The first path contains approximately 163 KB of path data and dominates the illustration.
- The remaining 35 paths are smaller detail paths.
- There are no semantic IDs identifying head, body, whiskers, mane, or legs.

The path count cannot be treated as a list of body parts. The main path visually combines large portions of the dragon illustration and its engraving strokes. A further syntax inspection found 725 absolute `M` subpath starts inside that first compound path. This is a useful lead: some linework may be separable at subpath level, but those 725 subpaths are still not semantic body parts and must be mapped visually before extraction.

## Proposed semantic rig

These are visual regions to segment from the rendered source, not a claim that matching SVG paths already exist:

1. **Head assembly** — skull, muzzle, jaw, horns, ears, and facial engraving. Keep the face proportions and expression unchanged.
2. **Whiskers / beard / mane accents** — separate only where their contours can be isolated cleanly; use restrained secondary motion.
3. **Neck transition** — a short overlap region between the head and the first body segment. Avoid a visible cut across the mane.
4. **Serpentine torso** — use several overlapping body sections or a mesh/deformation strategy. The long coiled silhouette must remain continuous; do not rotate the entire coil as one rigid piece.
5. **Four legs** — segment upper attachment and lower claw/paw regions only where the source contours allow clean overlap. Preserve their original placement and anatomy.
6. **Tail end** — isolate the terminal section only if it can be separated without cutting through important cross-hatching.

There are no wing layers or wing animation requirements for this artwork.

## Animation direction

- Primary motion: slow serpentine body undulation / uncoiling.
- Secondary motion: subtle head turn or lift, whisker and mane follow-through, small leg gait adjustments.
- Keep motion restrained so the engraving remains readable.
- Avoid large rigid rotations of body sections that expose gaps or break the coil silhouette.
- Any flight staging in the storyboard must be adapted to this wingless dragon (for example, the dragon rises through clouds with a gliding serpentine body pose rather than flapping wings).

## Implementation constraints

1. Keep `Dragon.svg` unchanged as the canonical artwork.
2. Use the rendered original as the visual reference for every mask.
3. Prefer duplicated source artwork with carefully authored clip paths / masks and overlap patches over redrawing the dragon.
4. A mesh/deformation approach may be preferable for the continuous torso if independent SVG masks produce obvious seams.
5. Preserve all original linework and cross-hatching at rest.
6. Drive all animation deterministically from Remotion's frame clock.

## Acceptance criteria

- [x] Reject the mismatched procedural placeholder.
- [x] Preserve the original SVG unchanged.
- [x] Render and visually inspect the supplied original artwork.
- [x] Correct the rig concept: this asset has no wings and is serpentine.
- [ ] Define precise segmentation masks against the actual contours.
- [ ] Reconstruct the neutral pose with no visible seams or missing engraving.
- [ ] Verify subtle head, whisker, limb, and torso motion.
- [ ] Run lint, typecheck, and render QA before accepting M2.


## Visual segmentation review

A white-background raster preview was generated from the exact source SVG and reviewed. The attached review overlay is a **coarse region map only**; its rectangles are visual envelopes, not final clip paths or mask contours.

Approximate envelopes below are expressed in the original SVG viewBox coordinate system (`1224.6 × 1655.6`). They are useful for locating regions during the next contour-authoring pass, but must not be used directly as clipping geometry.

| Region | Approximate SVG envelope | Rigging note |
|---|---|---|
| Head / mane | x 870–1191, y 612–993 | Keep skull, muzzle, horns, whiskers, and mane visually coherent. Prefer head as one assembly initially. |
| Neck transition | x 626–953, y 775–1211 | Overlaps head/mane and torso; use hidden overlap under mane. |
| Upper body coil | x 170–1034, y 61–531 | Continuous body contour; avoid a rectangular cut. |
| Left body coil | x 143–531, y 476–1347 | Same continuous torso; candidate deformation region, not an independent rigid segment. |
| Lower body coil | x 245–925, y 1157–1525 | Preserve continuous underside contour and scale cross-hatching. |
| Tail tip / terminal plume | x 612–1034, y 20–218 | Separate only if its root can be isolated without severing adjacent body strokes. |
| Leg 1 (upper-right) | x 885–1075, y 224–531 | Candidate limb assembly; locate attachment pivot from the original contour. |
| Leg 2 (left-middle) | x 88–374, y 558–844 | Candidate limb assembly; retain overlap with body. |
| Leg 3 (lower-left) | x 20–347, y 1279–1646 | Candidate limb assembly; keep foot/claws intact. |
| Leg 4 (lower-right) | x 776–1211, y 1279–1593 | Candidate limb assembly; keep foot/claws intact. |

### What the preview confirms

- The head is on the right side of the composition, with the whiskers and mane extending rightward.
- The long serpentine torso forms the dominant coiled silhouette.
- Four legs are visible at upper-right, left-middle, lower-left, and lower-right.
- The uppermost long pointed strokes are the tail/terminal plume region, not a pair of wings.
- There is no wing anatomy in this source.

### Mask authoring order

1. Isolate each leg as a complete silhouette plus a small overlap patch hidden beneath the torso.
2. Isolate the head/mane assembly only if its boundary can follow the existing contours; keep whiskers as static initially.
3. Treat the torso as one continuous artwork layer for the first motion test. Test mesh/deformation on a duplicate before considering segmented torso pieces.
4. Isolate the terminal tail/plume last; its relation to the upper coil must be checked at full resolution.
5. Compare the neutral reconstruction against the original with a difference image. Any missing strokes, doubled strokes, or silhouette drift is a failure.

The bounding envelopes above are deliberately not presented as finished masks. The source's dominant compound path still requires contour-level segmentation and overlap design. Its 725 subpaths should be inventoried by rendered position and connected visual role; do not split by index alone.


## Compound-path inspection findings

The dominant path was split at its 725 SVG moveto subpaths and rendered as an inspection colormap, then selected subpaths were rendered independently against the source silhouette.

Confirmed observations:

- Subpath index 0 is a near-complete solid dragon silhouette spanning almost the entire illustration. It includes the head, coiled torso, and all four legs in one connected base shape. It is not a rig part.
- Subpath index 55 is a large, separate interior body/scale mass in the central coil. It is a visual detail layer, not a complete torso segment or an independent deformable limb.
- Several other large-area subpaths (including indices 24, 23, 30, 35, and 37) resolve to small isolated fragments or narrow detail strokes when rendered independently. Their index numbers do not correspond to anatomical parts.
- The remaining path elements are also mostly independent detail shapes; their existence does not provide clean anatomical separation of the main silhouette.

### Consequence for the rig

Do **not** build a skeleton by assigning the 725 subpaths to bones. The legs are fused into the base silhouette, and the torso is a continuous coil. A useful moving rig requires newly authored masks and overlap artwork on top of the preserved source:

1. Keep the original SVG as the immutable reference layer.
2. Trace a separate silhouette mask for each leg, following the actual contour and extending beneath the torso to create a hidden overlap.
3. Create a matching body holdout/patch to cover the gap left by each extracted limb.
4. Repeat for the head only after the limb extraction method is proven.
5. Keep the torso static for the first rig test; any deformation is a later experiment on a duplicate layer.

### Current decision

No rig component is approved for animation yet. The subpath inspection proves that index-based extraction is unsafe; it does not prove that clean masks have been authored. The next implementation artifact must be a neutral-pose mask prototype for **one** leg, rendered over the original at full resolution and compared pixel-for-pixel. Do not proceed to all four legs until that test has no visible seams or missing engraving.

## Current status

The source artwork is now understood visually, but it is **not yet rigged**. Precise mask paths and pivots still need to be authored against the actual contours. Do not mark M2 complete until the neutral-pose reconstruction and animation tests pass.


## First limb mask feasibility review

A coordinate-space review overlay was drawn for the lower-left limb candidate. It is **rejected as the first extraction target**.

Reason: its shoulder boundary visually merges into the lower coil's cross-hatched body mass. A simple closed mask would either cut away body engraving or leave a visible seam. The overlap patch required to hide the original limb would also erase part of the coil. The overlay is therefore a review aid, not an approved mask.

The upper-right limb is the better first candidate for further contour study: its forearm and claw silhouette are more clearly separated from the surrounding negative space, and its scale bands are visually distinct. Its shoulder still merges into the body, so extraction must terminate at a carefully chosen hidden overlap line rather than attempting to separate the whole limb.

### Updated order

1. Study the upper-right limb at full SVG resolution and mark a proposed shoulder cut line.
2. Create a contour mask that includes the complete visible forearm and claw assembly, with a small hidden overlap into the body.
3. Keep the original limb underneath for the neutral-pose comparison; do not erase or move the original artwork yet.
4. Render the extracted duplicate as a separate layer and verify its contour coverage.
5. Only after that passes, design the body holdout patch and test a minimal transform.
6. Return to the lower-left limb only after a robust overlap technique exists.

### Acceptance gate

The current review does not deliver a production-ready mask. It establishes that the lower-left limb is a poor first candidate and that the upper-right limb should be inspected first. No limb animation is approved until the extracted layer and holdout reconstruct the source without visible gaps, doubled strokes, or lost cross-hatching.


## Upper-right limb contour study

A translucent review overlay was authored against the white-background render at the SVG's native coordinate dimensions. It identifies a provisional extraction envelope around the striped forelimb extending toward the upper-right paw.

Review result: **not approved as a production mask**.

- The shoulder/root is interwoven with the mane and torso linework.
- The visible limb contour and paw/claw strokes are not cleanly represented by a simple polygon.
- The current overlay is a rough envelope and does not establish a closed contour around every claw stroke.
- A rectangular or polygonal crop would include unrelated mane/body marks or omit parts of the paw.

This confirms that the limb needs a hand-traced SVG path mask (or an authored raster alpha mask) rather than a coarse polygon. Keep this overlay as a review artifact only; do not use it in the rendered composition.

### Decision gate

No production mask, holdout patch, or animated limb has been added. The next valid step is contour authoring at high zoom with the original SVG visible underneath, tracing the limb silhouette and a hidden shoulder overlap. If the shoulder cannot be separated without cutting through essential mane strokes, keep this limb static and select another animation strategy (camera movement, body parallax, head/mane micro-motion) rather than damaging the source illustration.
