# Nox Aeterna — Dragon Rig Prototype (M2)

## Goal

Prove the frame-driven character rig before integrating the final dragon artwork into the main sequence. This prototype is intentionally independent of the existing `Dragon.svg`, which remains preserved as a visual reference and is not rig-ready.

## Composition

- Remotion composition ID: `NoxDragonRigPrototype`
- Source: `src/compositions/NoxDragonRigPrototype.tsx`
- Canvas: 1080 × 1920
- Frame rate: 30 FPS
- Duration: 180 frames (6 seconds)

## Semantic rig structure

| Part | Pivot / control | Motion |
|---|---|---|
| Far wing | (465, 325) | Flaps with phase offset |
| Near wing | (430, 340) | Flaps opposite the far wing |
| Torso | Parent translation | Small vertical body bob |
| Head | Local vertical offset | Subtle nod |
| Tail | (280, 415) | Delayed follow-through |
| Front / rear legs | Individual pivots | Small counter-motion |

All motion derives directly from `useCurrentFrame()`. There are no timers, autoplay timelines, or wall-clock dependencies. Rendering the same frame out of order must produce the same pose.

## Current limitations

- The dragon is a procedural silhouette study, not the final Nox Aeterna dragon illustration.
- Engraving detail is deliberately restrained; final artwork still needs hand-authored semantic layers and consistent cross-hatching.
- The wing geometry is a prototype and needs visual QA at upstroke, midstroke, and downstroke before acceptance.
- The prototype tests articulated motion and frame determinism, not final scene composition, camera choreography, or fire interaction.

## M2 acceptance checklist

- [x] Semantic parts are explicit in source; no numeric path-index animation.
- [x] Near and far wings have independent pivots and phase offsets.
- [x] Body bob, head nod, tail follow-through, and leg motion are frame-derived.
- [x] Original `Dragon.svg` remains untouched.
- [ ] Render and inspect upstroke, midstroke, and downstroke stills.
- [ ] Verify lint and TypeScript checks.
- [ ] Verify a six-second MP4 render at concurrency 1.
- [ ] Replace procedural geometry with final segmented engraving artwork after visual approval.

## Next step

Run the prototype locally and review the three wing phases. Do not integrate this placeholder dragon into the final Nox Aeterna sequence until its silhouette, joints, and wing overlap are approved.
