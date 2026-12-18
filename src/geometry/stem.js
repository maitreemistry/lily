import { Organ } from './organ.js';
import { lerp, clamp } from './math.js';
import { PAL } from '../render/palette.js';
import { CONFIG } from '../config.js';

/**
 * The stem: a cubic Bézier from below the viewport up to the back of the
 * flower head, swept into a ribbon that bulges toward the viewer (cylinder).
 * Keeps its centreline so the leaves can attach to it.
 */
export class Stem extends Organ {
  constructor(c) {
    super({
      name: 'stem', kind: 'stem', S: 56, V: 9, layer: 1,
      sizeMul: CONFIG.sizes.stem, baseAlpha: 0.9, tintSlot: PAL.green + 6, veinInset: 0.9,
      s0: 0.005, s1: 0.995,
    });
    this.w0 = c.width[0];
    this.w1 = c.width[1];
    this.bottomX = c.bottomX;
    this.cx = new Float32Array(this.S);
    this.cy = new Float32Array(this.S);
    this.cz = new Float32Array(this.S);
  }

  build(_pose, fl) {
    const S = this.S, V = this.V;
    const M = fl.headM, P = fl.headP;
    // attach behind the head centre, along -axis
    const ax = P[0] - M[2] * 0.11, ay = P[1] - M[5] * 0.11, az = P[2] - M[8] * 0.11;
    const yb = fl.yBottom;
    const b0 = [this.bottomX, yb, -0.22];
    const b3 = [ax, ay, az];
    const span = b3[1] - b0[1];
    const b1 = [b0[0] - 0.26, b0[1] + span * 0.36, -0.16];
    const b2 = [b3[0] + 0.16, b3[1] - span * 0.32, b3[2] - 0.12];

    for (let i = 0; i < S; i++) {
      const s = i / (S - 1), u = 1 - s;
      const c0 = u * u * u, c1 = 3 * u * u * s, c2 = 3 * u * s * s, c3 = s * s * s;
      const x = c0 * b0[0] + c1 * b1[0] + c2 * b2[0] + c3 * b3[0];
      const y = c0 * b0[1] + c1 * b1[1] + c2 * b2[1] + c3 * b3[1];
      const z = c0 * b0[2] + c1 * b1[2] + c2 * b2[2] + c3 * b3[2];
      const d0 = 3 * u * u, d1 = 6 * u * s, d2 = 3 * s * s;
      let tx = d0 * (b1[0] - b0[0]) + d1 * (b2[0] - b1[0]) + d2 * (b3[0] - b2[0]);
      let ty = d0 * (b1[1] - b0[1]) + d1 * (b2[1] - b1[1]) + d2 * (b3[1] - b2[1]);
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl;
      ty /= tl;
      const sx = -ty, sy = tx; // side vector in the picture plane
      const w = lerp(this.w0, this.w1, s);
      this.cx[i] = x;
      this.cy[i] = y;
      this.cz[i] = z;
      for (let j = 0; j < V; j++) {
        const v = -1 + (2 * j) / (V - 1);
        const k = i * V + j;
        this.wx[k] = x + sx * v * w;
        this.wy[k] = y + sy * v * w;
        this.wz[k] = z + w * 0.8 * Math.sqrt(1 - v * v);
      }
    }
  }

  pointAt(s) {
    const f = clamp(s) * (this.S - 1);
    const i = Math.min(this.S - 2, Math.floor(f));
    const t = f - i;
    return [lerp(this.cx[i], this.cx[i + 1], t), lerp(this.cy[i], this.cy[i + 1], t), lerp(this.cz[i], this.cz[i + 1], t)];
  }

  colorAt(s, v, rnd) {
    const t = clamp(0.78 - 0.4 * s + 0.22 * Math.abs(v) + (rnd() - 0.5) * 0.2);
    return PAL.green + Math.round(t * 9);
  }
}
