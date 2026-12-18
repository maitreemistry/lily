import { Organ } from './organ.js';
import { TAU, DEG, lerp, clamp, smoothstep } from './math.js';
import { PAL } from '../render/palette.js';
import { CONFIG } from '../config.js';

/** Lanceolate tepal outline: narrow claw, widest near 36 %, pointed tip. */
export function tepalWidth(s) {
  const a = Math.pow(Math.sin(Math.PI * Math.pow(s, 0.68)), 0.9);
  const claw = 0.07 * Math.pow(1 - s, 3);
  return a + claw;
}

/**
 * A tepal. The midrib is integrated from its elevation angle θ(s): rising out
 * of the throat, flattening, then recurving below the flower plane at the tip.
 * The surface hangs off the midrib: lateral spread × width profile, a gentle
 * trough (cup), wavy margins, and animated ripple along the petal normal.
 */
export class Petal extends Organ {
  constructor(c) {
    super({
      name: c.name,
      kind: 'petal',
      S: 40,
      V: 15,
      layer: 2,
      zBias: c.inner ? 0.035 : 0,
      baseAlpha: 0.97,
      hoverable: true,
      phase: c.phase,
      tintSlot: PAL.petal + 11,
      s0: 0.02,
      s1: 0.985,
    });
    this.inner = c.inner;
    this.phi = c.phi * DEG;
    this.length = c.length;
    this.width = c.width;
    this.th0 = c.th0 * DEG;
    this.thTip = c.thTip * DEG;
    this.wave = c.wave;
    this.waveFreq = c.waveFreq;
    this.wavePhase = c.wavePhase;
    this.edgeRipple = c.edgeRipple;
    this.r0 = c.r0;
    this.seed = c.seed;
    this.rear = false;
  }

  build(pose, fl) {
    const S = this.S, V = this.V, open = pose.open, M = fl.headM, P = fl.headP;
    const hov = this.hover;
    const L = this.length * lerp(0.8, 1, open) * (1 + 0.045 * hov);
    const W = this.width * lerp(0.86, 1, open);
    const cup = lerp(1.05, 0.3, open);
    const cphi = Math.cos(this.phi), sphi = Math.sin(this.phi);
    const ex = -sphi, ey = cphi; // lateral direction (in flower plane)
    const ds = 1 / (S - 1);
    const t = pose.t;
    const rip = pose.ripple * L;
    const thB0 = 80 * DEG, thB1 = 24 * DEG;
    let r = this.r0 * lerp(0.45, 1, open);
    let h = 0.045 * hov;

    for (let i = 0; i < S; i++) {
      const s = i * ds;
      const thO = this.th0 + (this.thTip - this.th0) * Math.pow(s, 1.55);
      const thB = thB0 + thB1 * s * s;
      const th = lerp(thB, thO, open);
      const ct = Math.cos(th), st = Math.sin(th);
      const w = L * W * tepalWidth(s);
      const env = smoothstep(0.08, 0.35, s) * (1 - smoothstep(0.86, 1, s));
      const waveS = Math.sin(TAU * this.waveFreq * s + this.wavePhase) * env;
      const edgeS = Math.sin(TAU * this.waveFreq * 1.37 * s + this.wavePhase * 1.7) * env;
      // layered ripple travelling along the petal
      const s15 = s * Math.sqrt(s);
      const r1 = Math.sin(TAU * 1.3 * s - t * 0.9 + this.seed * 3.1);
      const r2 = Math.sin(t * 1.27 + this.seed * 5.3 + s * 2.3);
      const r3 = Math.sin(t * 0.53 + this.seed * 1.7 - s * 4.1);
      const ripA = rip * s15 * (0.011 * r1 + 0.006 * r3);
      const ripB = rip * s15 * 0.009 * r2;

      const mx = r * cphi, my = r * sphi, mz = h;
      const nx = -st * cphi, ny = -st * sphi, nz = ct; // petal normal (faces the viewer)

      for (let j = 0; j < V; j++) {
        const v = -1 + (2 * j) / (V - 1);
        const av = v < 0 ? -v : v;
        const av3 = av * av * av;
        const lat = v * w * (1 + this.edgeRipple * av3 * edgeS);
        const off = cup * w * v * v + this.wave * w * av3 * waveS + ripA + ripB * v;
        this.putLocal(i * V + j, M, P, mx + ex * lat + nx * off, my + ey * lat + ny * off, mz + nz * off);
      }
      r += L * ct * ds;
      h += L * st * ds;
    }
  }

  /** Body tint strength across the petal (WebGL body mesh). */
  vertexBody(s, v) {
    const av = Math.abs(v);
    return 1.5 * (1 - 0.55 * av * av) * (1 - 0.35 * s);
  }

  sizeAt(s, v) {
    const z = CONFIG.sizes;
    return lerp(z.petalBase, z.petalTip, Math.pow(s, 1.1)) * (1 - z.petalEdge * v * v);
  }

  colorAt(s, v, rnd, kind) {
    if (kind === 1) return PAL.heart + Math.floor(rnd() * 3);
    const av = Math.abs(v);
    // yellow-green nectary stripe deep in the throat
    const stripeW = 0.2 * (1 - s / 0.55);
    if (s < 0.55 && av < stripeW * (0.75 + 0.5 * rnd())) {
      const t = clamp(s / 0.55 + (rnd() - 0.5) * 0.2);
      return PAL.stripe + Math.round(t * 4);
    }
    // ivory margins → blush → rose → deep rose at the throat
    let p = (1 - smoothstep(0.56, 0.985, av)) * (1 - 0.5 * smoothstep(0.55, 1.0, s)) * (0.86 + 0.3 * (1 - s));
    p += (rnd() - 0.5) * 0.14;
    p = clamp(p);
    return (this.rear ? PAL.petalDesat : PAL.petal) + Math.round(p * 13);
  }

  /** Stargazer spots: concentrated in the throat half, away from the margins. */
  scatterPoint(rnd) {
    const s = 0.05 + Math.pow(rnd(), 1.5) * 0.5;
    const v = (rnd() * 2 - 1) * 0.72 * (1 - s * 0.5);
    if (Math.abs(v) < 0.08) return null; // keep the stripe clean
    return { s, v };
  }
}
