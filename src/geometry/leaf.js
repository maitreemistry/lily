import { Organ } from './organ.js';
import { DEG, lerp, clamp } from './math.js';
import { PAL } from '../render/palette.js';
import { CONFIG } from '../config.js';

const leafWidth = (s) => Math.pow(Math.sin(Math.PI * Math.pow(s, 0.62)), 0.85) + 0.06 * (1 - s) * (1 - s);

/**
 * A long slender lily leaf: the midrib rises from the stem then arches over
 * and droops; the blade is V-folded along the midrib and twists along its
 * length so its apparent width changes, which sells the 3-D.
 * Parallel monocot venation = lines of constant v, exactly what the text follows.
 */
export class Leaf extends Organ {
  constructor(c, stem) {
    super({
      name: `leaf${c.idx}`, kind: 'leaf', S: 40, V: 11, layer: 1,
      sizeMul: CONFIG.sizes.leaf, baseAlpha: 0.88, phase: c.idx * 1.9,
      tintSlot: PAL.green + 5, s0: 0.02, s1: 0.985,
    });
    this.stem = stem;
    this.attach = c.attach;
    this.psi = c.psi * DEG;
    this.length = c.length;
    this.width = c.width;
    this.th0 = c.th0 * DEG;
    this.drop = c.drop * DEG;
    this.twist = c.twist;
    this.fold = c.fold;
  }

  build(pose) {
    const S = this.S, V = this.V, L = this.length;
    const base = this.stem.pointAt(this.attach);
    const flutter = Math.sin(pose.t * 0.8 + this.phase) * 0.05 * pose.motion;
    const psi = this.psi + Math.sin(pose.t * 0.31 + this.phase) * 0.03 * pose.motion;
    const Dx = Math.cos(psi), Dz = Math.sin(psi);
    const Ex = -Math.sin(psi), Ez = Math.cos(psi);
    const ds = 1 / (S - 1);
    let mx = base[0], my = base[1], mz = base[2];
    for (let i = 0; i < S; i++) {
      const s = i * ds;
      const th = this.th0 - this.drop * Math.pow(s, 1.4) + flutter * s * s;
      const ct = Math.cos(th), st = Math.sin(th);
      // tangent T = ct·D + st·Y, blade normal N0 = -st·D + ct·Y
      const N0x = -st * Dx, N0y = ct, N0z = -st * Dz;
      const tau = this.twist * s + 0.25;
      const ctau = Math.cos(tau), stau = Math.sin(tau);
      const Ex2 = Ex * ctau + N0x * stau, Ey2 = N0y * stau, Ez2 = Ez * ctau + N0z * stau;
      const Nx2 = N0x * ctau - Ex * stau, Ny2 = N0y * ctau, Nz2 = N0z * ctau - Ez * stau;
      const w = L * this.width * leafWidth(s);
      for (let j = 0; j < V; j++) {
        const v = -1 + (2 * j) / (V - 1);
        const off = this.fold * Math.abs(v) * w;
        const k = i * V + j;
        this.wx[k] = mx + Ex2 * v * w + Nx2 * off;
        this.wy[k] = my + Ey2 * v * w + Ny2 * off;
        this.wz[k] = mz + Ez2 * v * w + Nz2 * off;
      }
      mx += L * ct * Dx * ds;
      my += L * st * ds;
      mz += L * ct * Dz * ds;
    }
  }

  sizeAt(s, v) {
    return this.sizeMul * (1 - 0.22 * v * v) * lerp(1.05, 0.8, s);
  }

  colorAt(s, v, rnd) {
    const t = clamp(0.18 + 0.62 * s + 0.25 * Math.abs(v) + (rnd() - 0.5) * 0.22);
    return PAL.green + Math.round(t * 9);
  }
}
