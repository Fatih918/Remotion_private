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

The path count cannot be treated as a list of body parts. The main path visually combines large portions of the dragon illustration and its engraving strokes.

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

## Current status

The source artwork is now understood visually, but it is **not yet rigged**. Precise mask paths and pivots still need to be authored against the actual contours. Do not mark M2 complete until the neutral-pose reconstruction and animation tests pass.
