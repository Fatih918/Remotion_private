# Nox Aeterna — Original Dragon Artwork Preservation (M2)

## Decision

The first procedural dragon rig was rejected because its silhouette and anatomy did not match the committed `src/Medieval-fantasy/Dragon.svg`. It must not be used as the production dragon.

The original SVG is the visual source of truth. Do not redraw, stylize, or replace its dragon with generic geometry.

## Source asset facts

- ViewBox: `0 0 1224.6 1655.6`
- 36 path elements inside one group.
- The first path contains approximately 163 KB of path data and dominates the illustration.
- The remaining 35 paths are small detail paths.
- There are no semantic IDs identifying wings, head, torso, or tail.

These facts mean the file cannot be safely rigged by assigning transforms to path indices. Path count is not equivalent to body-part count.

## Revised implementation strategy

1. Keep `Dragon.svg` unchanged as the canonical source.
2. Produce a rendered reference preview at the composition's target aspect ratio and inspect the silhouette before authoring masks.
3. Define semantic regions from the actual illustration: near wing, far wing, torso, head/neck, tail, and legs.
4. Preserve the original artwork using extracted/clipped regions and overlap patches. Do not approximate those shapes with newly drawn dragon anatomy.
5. Animate only after masks and joint pivots visually match the source at rest.
6. Drive every transform from Remotion's frame clock. Avoid wall-clock animation and autoplay.

## Why segmentation is not implemented yet

The dominant path is a compound path with no semantic boundaries. Without a visual reference and deliberate mask geometry, cutting it by guessed coordinates risks deleting details, creating seams, or changing the dragon's silhouette. The next code change must be based on a rendered view of the exact committed SVG.

## Acceptance criteria

- [x] Reject the mismatched procedural placeholder.
- [x] Preserve the original SVG unchanged.
- [x] Document the source structure and segmentation constraints.
- [ ] Render and inspect the exact original SVG.
- [ ] Define mask boundaries and joint pivots against the visible artwork.
- [ ] Verify the neutral pose reconstructs the original image with no visible seams.
- [ ] Verify wing animation preserves silhouette and engraving detail.
- [ ] Run lint, typecheck, and render QA before accepting M2.

## Next action

Create a preview of the committed `Dragon.svg` and provide it for visual segmentation review. Do not invent mask coordinates before inspecting the exact artwork.
