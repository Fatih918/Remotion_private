# Flat Earth What-If Explainer

A 60-second, 9:16 Indonesian science explainer built as a standalone Remotion composition.

## Generate audio assets

Requires the repository dependencies and an internet connection for Edge TTS:

```bash
npm run generate:flat-earth-audio
```

The script writes a single Indonesian voice-over MP3 and deterministic procedural ambient / impact WAVs to `public/audio/flat-earth/`. It uses the Indonesian Microsoft Edge neural voice `id-ID-ArdiNeural` as a fallback. If using ElevenLabs, generate the complete narration as one MP3 and replace `public/audio/flat-earth/voiceover.mp3` with that file. Do not split the narration into scene clips; the composition plays this one continuous track from frame 0.

## Render

```bash
npx remotion render src/index.ts FlatEarthWhatIf out/flat-earth-what-if.mp4 --codec=h264 --crf=17 --concurrency=1
```

Composition: 720x1280, 30 FPS, 1,800 frames (60 seconds). Scene boundaries follow the narration: 00:00, 00:06, 00:12, 00:19, 00:26, 00:33, 00:39, 00:46, 00:53, and 01:00. The voice-over remains one continuous MP3 track.

## Editorial / scientific notes

This is a thought experiment, not an endorsement of flat-Earth claims. The narration distinguishes the hypothetical disc model from observations. It avoids asserting that a flat disc has one universally accepted physical model: under ordinary Newtonian gravity, the direction and magnitude of gravitational attraction would vary across such a disc, creating major problems for a level ocean and atmosphere. The closing identifies Earth's measured shape as an oblate spheroid (approximately spherical, slightly flattened at the poles).

## Motion-design implementation

The composition applies the Remotion motion-graphics skill principles: spring entrances, Bézier easing with clamped interpolation, staggered word choreography, faster scene exits, a five-layer background/visual/type/grade/grain-vignette stack, breathing idle elements, beat-like impact cues, and a dedicated theme object.

## Verification

Run `npm run lint`, place the complete ElevenLabs narration at `public/audio/flat-earth/voiceover.mp3` (or generate the fallback audio), render the composition, then extract and inspect frames near scene boundaries (frames 15, 195, 375, 585, 795, 1005, 1185, 1395, and 1605). Listen to the complete narration and confirm its duration fits the 60-second composition; if it runs longer, extend the composition or adjust scene boundaries rather than cutting the voice-over.
