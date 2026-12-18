import { TAU } from '../geometry/math.js';

const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/**
 * One pass over every instance:
 *   home position + tangent from the organ's projected grid (bilinear)
 *   → shimmer / light / depth alpha
 *   → transition blend toward an "away" position (intro scatter or dissolve swirl)
 *   → pointer repulsion, bloom pulses and spring-back physics
 *
 * c = { t, dt, dpr, W, H, S, cfg, pointer:{x,y,active} (device px),
 *       pulses:[{x,y,age}], trans:{mode,T}|null, shimmer, head:{x,y}, minWH }
 */
export function updateInstances(I, organs, c) {
  const { t, dt, dpr, W, H, S, cfg } = c;
  const P = cfg.pointer;
  const glowDecay = Math.exp(-dt * P.glowDecay);
  const kS = P.spring, cD = P.damping;
  const R = P.radius * dpr, R2 = R * R, repel = P.force * dpr, glowAmt = P.glow;
  const pAct = c.pointer.active;
  const ppx = c.pointer.x, ppy = c.pointer.y;
  const shAmp = c.shimmer, shSpeed = cfg.idle.shimmerSpeed, shFreq = cfg.idle.shimmerFreq;

  // pulses
  const PU = cfg.pulse;
  const pulses = c.pulses;
  const np = pulses.length;
  const pr = new Float32Array(np * 4); // x, y, radius, strength
  for (let q = 0; q < np; q++) {
    const p = pulses[q];
    pr[q * 4] = p.x;
    pr[q * 4 + 1] = p.y;
    pr[q * 4 + 2] = p.age * PU.speed * dpr;
    pr[q * 4 + 3] = Math.max(0, 1 - p.age / PU.life);
  }
  const pW = PU.width * dpr, pImp = PU.impulse * dpr;

  // transition
  const tr = c.trans;
  const mode = tr ? tr.mode : null;
  const T = tr ? tr.T : 0;
  const D = cfg.dissolve;
  const hx0 = c.head.x, hy0 = c.head.y, swR = c.minWH * 0.5;
  const driftA = 34 * dpr;

  for (let oi = 0; oi < organs.length; oi++) {
    const o = organs[oi];
    if (o.end <= o.start) continue;
    const px = o.px, py = o.py, lit = o.lit, V = o.V;
    const oA = o.alpha * o.dim * (1 + 0.32 * o.hover) * (c.alphaMul || 1);
    const oG = o.glowPulse * 0.55;
    const sizeK = S * (1 + 0.05 * o.hover);
    let blendSum = 0;

    for (let k = o.start, e = o.end; k < e; k++) {
      const idx = I.gi[k], fs = I.fs[k], fv = I.fv[k], fs1 = 1 - fs, fv1 = 1 - fv;
      const b0 = idx + V;
      const x00 = px[idx], x01 = px[idx + 1], x10 = px[b0], x11 = px[b0 + 1];
      const y00 = py[idx], y01 = py[idx + 1], y10 = py[b0], y11 = py[b0 + 1];
      let hx = (x00 * fv1 + x01 * fv) * fs1 + (x10 * fv1 + x11 * fv) * fs;
      let hy = (y00 * fv1 + y01 * fv) * fs1 + (y10 * fv1 + y11 * fv) * fs;
      let tx = (x10 - x00) * fv1 + (x11 - x01) * fv;
      let ty = (y10 - y00) * fv1 + (y11 - y01) * fv;
      const L = (lit[idx] * fv1 + lit[idx + 1] * fv) * fs1 + (lit[b0] * fv1 + lit[b0 + 1] * fv) * fs;
      let inv = 1 / Math.sqrt(tx * tx + ty * ty + 1e-12);
      tx *= inv;
      ty *= inv;
      if (I.flip[k]) {
        tx = -tx;
        ty = -ty;
      }

      // traveling highlight base → tip
      const sb = 0.5 + 0.5 * Math.sin(TAU * (I.s[k] * shFreq - t * shSpeed) + o.phase);
      const sb2 = sb * sb;
      let alpha = I.baseA[k] * L * oA * (1 + shAmp * (sb2 * sb2 * sb2 - 0.2));

      // transitions
      let bl = 0;
      if (mode !== null) {
        const st = I.stagger[k];
        if (mode === 'intro') {
          bl = 1 - ease((T - I.delay[k]) / I.dur[k]);
          alpha *= Math.min(1, T * 1.4);
        } else if (mode === 'dissolve') {
          if (T < D.hold) bl = ease((T - (1 - st) * D.outSpread - I.phase[k] * 0.25) / D.out);
          else bl = 1 - ease((T - D.hold - st * D.inSpread - I.phase[k] * 0.3) / D.in);
        }
        if (bl > 0.0005) {
          let ax, ay, adx, ady;
          if (mode === 'intro') {
            const ph = I.phase[k] * TAU;
            ax = I.sx[k] * W + Math.sin(t * 0.37 + ph) * driftA;
            ay = I.sy[k] * H + Math.cos(t * 0.29 + ph * 1.7) * driftA;
            const an = I.ang[k] + t * 0.25;
            adx = Math.cos(an);
            ady = Math.sin(an);
          } else {
            const r = I.swr[k];
            const an = I.swa[k] + t * (0.3 + 0.45 / (0.25 + r));
            const ca = Math.cos(an), sa = Math.sin(an);
            ax = hx0 + ca * r * swR;
            ay = hy0 + sa * r * swR * 0.8;
            adx = -sa;
            ady = ca;
          }
          // curved path: straight blend + perpendicular arc
          const dx = ax - hx, dy = ay - hy;
          const arc = Math.sin(Math.PI * bl) * I.curve[k] * 0.32;
          hx += dx * bl - dy * arc;
          hy += dy * bl + dx * arc;
          tx += (adx - tx) * bl;
          ty += (ady - ty) * bl;
          inv = 1 / Math.sqrt(tx * tx + ty * ty + 1e-12);
          tx *= inv;
          ty *= inv;
          alpha *= 1 - 0.45 * bl;
        }
      }
      I.blend[k] = bl;
      blendSum += bl;

      // physics in device px
      let ox = I.offX[k], oy = I.offY[k], vx = I.velX[k], vy = I.velY[k];
      let g = I.glow[k] * glowDecay;
      const x0 = hx + ox, y0 = hy + oy;
      if (pAct) {
        const dx = x0 - ppx, dy = y0 - ppy, d2 = dx * dx + dy * dy;
        if (d2 < R2) {
          const d = Math.sqrt(d2) + 0.001;
          const f = 1 - d / R, f2 = f * f;
          const acc = (f2 * repel * dt) / d;
          vx += dx * acc;
          vy += dy * acc;
          if (f2 * glowAmt > g) g = f2 * glowAmt;
        }
      }
      for (let q = 0; q < np; q++) {
        const qi = q * 4;
        const dx = x0 - pr[qi], dy = y0 - pr[qi + 1];
        const d = Math.sqrt(dx * dx + dy * dy) + 0.001;
        const u = (d - pr[qi + 2]) / pW;
        if (u > -2 && u < 2) {
          const w = 1 - u * u * 0.25;
          const band = w * w * pr[qi + 3];
          const acc = (band * pImp * dt) / d;
          vx += dx * acc;
          vy += dy * acc;
          if (band * PU.glow > g) g = band * PU.glow;
        }
      }
      if (oG > g) g = oG;
      if (ox !== 0 || oy !== 0 || vx !== 0 || vy !== 0) {
        vx += (-kS * ox - cD * vx) * dt;
        vy += (-kS * oy - cD * vy) * dt;
        ox += vx * dt;
        oy += vy * dt;
        if (ox * ox + oy * oy < 0.0004 && vx * vx + vy * vy < 0.0004) ox = oy = vx = vy = 0;
        I.offX[k] = ox;
        I.offY[k] = oy;
        I.velX[k] = vx;
        I.velY[k] = vy;
      }

      I.x[k] = hx + ox;
      I.y[k] = hy + oy;
      I.cx[k] = tx;
      I.cy[k] = ty;
      I.alpha[k] = alpha;
      I.glow[k] = g;
      I.sizePx[k] = I.size[k] * sizeK;
    }
    o.assembled = 1 - blendSum / (o.end - o.start);
  }
}
