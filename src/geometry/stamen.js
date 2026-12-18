import { Organ } from './organ.js';
import { DEG, lerp, smoothstep } from './math.js';
import { PAL } from '../render/palette.js';
import { CONFIG } from '../config.js';

/**
 * A thin curved tube rising out of the throat (filament or style). Stores its
 * tip frame in head-local coordinates so anthers / the stigma can attach.
 */
class Tube extends Organ {
  constructor(o, c) {
    super({ S: 22, V: 3, layer: 3, veins: 'single', fillAlpha: 0, ...o });
    this.phi = c.phi * DEG;
    this.length = c.length;
    this.th0 = c.th0 * DEG;
    this.thTip = c.thTip * DEG;
    this.width = c.width;
    this.tip = { p: [0, 0, 0], T: [0, 0, 1], N: [0, 1, 0], E: [1, 0, 0] };
  }

  build(pose, fl) {
    const S = this.S, V = this.V, open = pose.open, M = fl.headM, P = fl.headP;
    const L = this.length * lerp(0.32, 1, open);
    const sway = Math.sin(pose.t * 0.7 + this.phase * 6.3) * 0.035 * pose.motion;
    const cphi = Math.cos(this.phi + sway * 0.5), sphi = Math.sin(this.phi + sway * 0.5);
    const ex = -sphi, ey = cphi;
    const ds = 1 / (S - 1);
    let r = 0.012, h = 0.004;
    for (let i = 0; i < S; i++) {
      const s = i * ds;
      const thO = this.th0 + (this.thTip - this.th0) * Math.pow(s, 1.3) + sway * s;
      const th = lerp(86 * DEG, thO, open);
      const ct = Math.cos(th), st = Math.sin(th);
      const mx = r * cphi, my = r * sphi, mz = h;
      const w = this.width * (1 - 0.3 * s);
      for (let j = 0; j < V; j++) {
        const lat = (j - 1) * w;
        this.putLocal(i * V + j, M, P, mx + ex * lat, my + ey * lat, mz);
      }
      if (i === S - 1) {
        const t = this.tip;
        t.p[0] = mx; t.p[1] = my; t.p[2] = mz;
        t.T[0] = ct * cphi; t.T[1] = ct * sphi; t.T[2] = st;
        t.N[0] = -st * cphi; t.N[1] = -st * sphi; t.N[2] = ct;
        t.E[0] = ex; t.E[1] = ey; t.E[2] = 0;
      }
      r += L * ct * ds;
      h += L * st * ds;
    }
    this.alpha = smoothstep(0.4, 0.92, open);
  }
}

export class Filament extends Tube {
  constructor(c) {
    super({ name: 'filament', kind: 'filament', sizeMul: CONFIG.sizes.filament, baseAlpha: 1, phase: c.phase }, c);
  }
  colorAt(_s, _v, rnd) {
    return PAL.filament + (rnd() < 0.5 ? 0 : 1);
  }
}

export class Style extends Tube {
  constructor(c) {
    super({ name: 'pistil', kind: 'style', sizeMul: CONFIG.sizes.style, baseAlpha: 0.85, phase: 0.37 }, c);
  }
  build(pose, fl) {
    super.build(pose, fl);
    this.alpha = smoothstep(0.3, 0.85, pose.open);
  }
  colorAt(s, _v, rnd) {
    return PAL.pistil + (s > 0.6 && rnd() < 0.5 ? 1 : 0);
  }
}

/** Versatile anther: an elongated capsule pivoting crosswise on the filament tip. */
export class Anther extends Organ {
  constructor(c, filament) {
    super({
      name: 'anther', kind: 'anther', S: 16, V: 9, layer: 3, zBias: 0.02,
      sizeMul: CONFIG.sizes.anther, baseAlpha: 0.96, phase: c.phase, veinInset: 0.85,
      tintSlot: PAL.anther + 1, fillTint: 2.6, s0: 0.04, s1: 0.96,
    });
    this.f = filament;
    this.len = c.antherLength;
    this.wid = c.antherWidth;
    this.swing = c.swing;
  }

  build(pose, fl) {
    const S = this.S, V = this.V, M = fl.headM, P = fl.headP;
    const { p, T, N, E } = this.f.tip;
    const sc = lerp(0.45, 1, pose.open);
    const sw = this.swing + Math.sin(pose.t * 1.1 + this.phase * 5) * 0.1 * pose.motion;
    const ca = Math.cos(sw), sa = Math.sin(sw);
    // long axis A (mostly across the filament) and short axis B
    const A = [E[0] * ca + T[0] * sa, E[1] * ca + T[1] * sa, E[2] * ca + T[2] * sa];
    const B = [T[0] * ca - E[0] * sa, T[1] * ca - E[1] * sa, T[2] * ca - E[2] * sa];
    const cx = p[0] + N[0] * 0.006, cy = p[1] + N[1] * 0.006, cz = p[2] + N[2] * 0.006;
    for (let i = 0; i < S; i++) {
      const s = i / (S - 1);
      const along = (s - 0.5) * this.len * sc;
      const prof = Math.pow(Math.sin(Math.PI * (0.04 + s * 0.92)), 0.55);
      for (let j = 0; j < V; j++) {
        const v = -1 + (2 * j) / (V - 1);
        const w = v * this.wid * prof * sc;
        const bulge = this.wid * 0.6 * Math.sqrt(1 - v * v) * prof * sc;
        this.putLocal(
          i * V + j, M, P,
          cx + A[0] * along + B[0] * w + N[0] * bulge,
          cy + A[1] * along + B[1] * w + N[1] * bulge,
          cz + A[2] * along + B[2] * w + N[2] * bulge,
        );
      }
    }
    this.alpha = this.f.alpha;
  }

  sizeAt(_s, v) {
    return this.sizeMul * (1 - 0.2 * v * v);
  }
  colorAt(_s, v, rnd) {
    const t = Math.min(1, Math.max(0, 0.25 + 0.55 * Math.abs(v) + (rnd() - 0.5) * 0.4));
    return PAL.anther + Math.round(t * 3);
  }
}

/** Three-lobed stigma cap at the end of the style; decorated with tiny hearts. */
export class Stigma extends Organ {
  constructor(c, style) {
    super({
      name: 'stigma', kind: 'stigma', S: 6, V: 13, layer: 3, zBias: 0.03, veins: 'none',
      sizeMul: CONFIG.sizes.heart * 0.8, baseAlpha: 0.95, tintSlot: PAL.pistil + 1, fillTint: 5,
    });
    this.st = style;
    this.radius = c.stigma;
    this.scatterCount = 14;
  }
  build(pose, fl) {
    const S = this.S, V = this.V, M = fl.headM, P = fl.headP;
    const { p, T, N, E } = this.st.tip;
    const rad = this.radius * lerp(0.4, 1, pose.open);
    for (let i = 0; i < S; i++) {
      const s = i / (S - 1);
      for (let j = 0; j < V; j++) {
        const a = Math.PI * (-1 + (2 * j) / (V - 1));
        const rr = rad * s * (1 + 0.24 * Math.cos(3 * a));
        const ca = Math.cos(a) * rr, sa = Math.sin(a) * rr, dome = rad * 0.4 * (1 - s * s);
        this.putLocal(
          i * V + j, M, P,
          p[0] + E[0] * ca + N[0] * sa + T[0] * dome,
          p[1] + E[1] * ca + N[1] * sa + T[1] * dome,
          p[2] + E[2] * ca + N[2] * sa + T[2] * dome,
        );
      }
    }
    this.alpha = this.st.alpha;
  }
  scatterPoint(rnd) {
    return { s: 0.15 + rnd() * 0.75, v: rnd() * 2 - 1 };
  }
  colorAt(_s, _v, rnd) {
    return PAL.pistil + 1 + (rnd() < 0.5 ? 1 : 0);
  }
}
