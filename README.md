# for reen

A single stargazer lily drawn from ~8,000 copies of the phrase *mait loves reen* (2,500 on phones),
laid along the petals' veins so the words themselves become the petal texture.

No dependencies and no bundler: the site is plain ES modules, so there is nothing to install.

```bash
npm start        # http://localhost:5173 (add ?fps for the frame meter)
npm run build    # copies index.html + src/ into dist/ (relative paths: Netlify, Vercel, GitHub Pages)
npm run preview  # serves dist/ at http://localhost:4173
```

Any static server works too (e.g. `python -m http.server`). Opening `index.html` straight from disk
(`file://`) does not, because browsers block ES module imports there.

## Interactions

| Input | Effect |
| --- | --- |
| move pointer / drag finger | words part around the pointer and spring back, glowing pink |
| hover a petal | it lifts and its words glow |
| click / tap | bloom pulse ripples through the text, hearts and pollen float up |
| double-click / double-tap | the lily dissolves into a swirl and reassembles |
| hold space / long-press | the flower closes into a bud, reopens on release |
| scroll / pinch (`+` `-`, `Esc` resets) | zoom until the phrases are readable |
| mouse / device tilt | parallax |
| type `reen` | rose-gold glow and a hand-drawn heart |
| click the water | rings of words ripple out and wobble the reflection |
| stay idle 20 s / rest the cursor near the upper-right stars | a hidden heart constellation draws itself |

Bottom-right corner: sound (generated with Web Audio), night/morning theme, replay bloom.

URL flags: `?fps` meter, `?n=5000` phrase count, `?theme=morning`, `?reduced`, `?static`,
`?canvas` (force the Canvas 2D fallback), `?nobloom`, `?noreflect`.

## Structure

- `scripts/`: zero-dependency local server and the copy-to-`dist/` build
- `src/config.js`: every tunable (count, geometry, colours, speeds, input)
- `src/geometry/`: parametric organs (tepals, stamens, pistil, stem, leaves) and the flower assembly
- `src/layout/`: vein flow lines → phrase positions, density-controlled, fitted to the target count
- `src/render/`: sprite atlas, WebGL2 instanced renderer (Canvas 2D fallback), per-frame instance update, bloom
- `src/interaction/`: gestures, hover picking, zoom camera, parallax
- `src/animation/`: idle, intro/dissolve/bud timelines, pulses, ambient particles, easter egg
- `src/background/`: sky canvas behind the lily (word stars, constellation, text moon / dawn sun,
  shooting stars, water ripples) and the CSS mist; the reflection itself is a pass in the WebGL composite

The renderer is WebGL2 because Canvas 2D measured ~17 ms per frame for 8k rotated sprites on a
mid-range laptop (Intel Arc iGPU). The WebGL path draws the same frame in ~1.5 ms of CPU time at a steady 60 fps.
