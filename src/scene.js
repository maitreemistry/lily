import { Flower } from './geometry/flower.js';
import { buildLayout } from './layout/layout.js';
import { buildPalette, tintCss } from './render/palette.js';
import { hexToRgb } from './geometry/math.js';
import { buildAtlas, measurePhrase } from './render/atlas.js';
import { clamp } from './geometry/math.js';

export const REST_POSE = {
  t: 0, open: 1, ripple: 0, motion: 0,
  headYaw: 0, headPitch: 0, swayAngle: 0, breathe: 1, viewYaw: 0, viewPitch: 0,
};

/** Viewport → where the flower sits and how big a petal is in css px. */
export function composition(W, H, cfg) {
  const C = cfg.composition;
  const portrait = H > W * 1.05;
  const scale = Math.min(H * C.scaleH, W * C.scaleW);
  const ox = W * 0.5;
  const oy = H * (portrait ? C.headYPortrait : C.headY);
  const B = cfg.background;
  const hz = H * (portrait ? B.horizonPortrait : B.horizon);
  // the stem ends at the waterline, so the lily rises out of the water
  const yBottom = -((hz - oy) / scale + 0.06);
  // reflection is squashed so the reflected head lands inside the water band
  const reflK = clamp((B.reflection.headAt * (H - hz)) / (hz - oy), 0.22, 1);
  return { scale, ox, oy, yBottom, portrait, W, H, hz, reflK };
}

/** Owns the flower geometry, the instance layout, palette and atlas. */
export class Scene {
  constructor(cfg) {
    this.cfg = cfg;
    this.flower = new Flower(cfg);
    this.aspect = measurePhrase(cfg);
    this.I = null;
    this.comp = null;
  }

  relayout(comp, target) {
    const { flower, cfg } = this;
    this.comp = comp;
    this.target = target;
    flower.yBottom = comp.yBottom;
    flower.update(REST_POSE);
    flower.project({ OX: 0, OY: 0, S: 1, F: cfg.composition.perspective });
    // the two petals furthest from the viewer are drawn desaturated
    [...flower.petals].sort((a, b) => a.avgZ - b.avgZ).forEach((p, i) => (p.rear = i < 2));

    const t0 = performance.now();
    const I = buildLayout(flower, target, cfg, this.aspect);
    this.layoutMs = performance.now() - t0;

    // intro stagger: stem first, then upward
    const yTop = I.yMin;
    const yBot = (comp.H - comp.oy) / comp.scale;
    const ic = cfg.intro;
    for (let k = 0; k < I.n; k++) {
      const st = 1 - clamp((I.ry[k] - yTop) / (yBot - yTop));
      I.stagger[k] = st;
      I.delay[k] = 0.12 + st * ic.spread + I.phase[k] * ic.jitter;
    }
    this.I = I;
    return I;
  }

  setTheme(theme) {
    this.theme = theme;
    this.palette = buildPalette(theme);
    this.atlas = buildAtlas(this.palette.css, this.cfg);
    const bg = hexToRgb(theme.bg);
    const half = () => 0.5;
    for (const o of this.flower.organs) {
      const t = Math.min(0.45, theme.fillTint * o.fillTint);
      o.fillColor = tintCss(theme.bg, this.palette.rgb[o.tintSlot], t);
      // per-vertex body colour (WebGL): the organ's own colour field, faintly
      o.bodyRgb = new Float32Array(o.S * o.V * 3);
      for (let i = 0; i < o.S; i++)
        for (let j = 0; j < o.V; j++) {
          const sv = i / (o.S - 1), vv = -1 + (2 * j) / (o.V - 1);
          const c = o.vertexBody ? this.palette.rgb[o.colorAt(sv, vv, half, 0)] : this.palette.rgb[o.tintSlot];
          const tt = Math.min(0.5, o.vertexBody ? t * o.vertexBody(sv, vv) : t);
          const k = (i * o.V + j) * 3;
          for (let q = 0; q < 3; q++) o.bodyRgb[k + q] = (bg[q] + (c[q] - bg[q]) * tt) / 255;
        }
    }
    return this.atlas;
  }
}
