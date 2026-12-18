import { KIND_PHRASE, KIND_HEART, KIND_DOT } from '../render/atlas.js';
import { OVERLAY, PAL } from '../render/palette.js';

/**
 * Free particles in "view space" (css px before zoom), so they stay put while
 * the camera zooms: golden pollen rising from the anthers, heart bursts on
 * click, and the occasional drift of loose phrases falling like a petal.
 */
export class Particles {
  constructor(cfg) {
    this.cfg = cfg;
    this.list = [];
    this.pollenAcc = 0;
    this.nextFall = 5 + Math.random() * 4;
  }

  clear() {
    this.list.length = 0;
  }

  add(p) {
    p.age = 0;
    p.wob = Math.random() * 6.28;
    this.list.push(p);
  }

  pollen(x, y, burst) {
    const r = Math.random;
    this.add({
      kind: KIND_DOT, color: OVERLAY.gold, glowy: true,
      x: x + (r() - 0.5) * 8, y: y + (r() - 0.5) * 6,
      vx: burst ? (r() - 0.5) * 120 : (r() - 0.5) * 6,
      vy: burst ? -40 - r() * 110 : -9 - r() * 14,
      drag: burst ? 1.6 : 0, lift: burst ? -6 : 0,
      size: 2 + r() * 2.6, rot: 0, vr: 0,
      life: burst ? 2 + r() * 1.6 : 5.5 + r() * 4, alpha: 0, peak: 0.55 + r() * 0.4,
    });
  }

  hearts(x, y, n) {
    const r = Math.random;
    for (let i = 0; i < n; i++) {
      this.add({
        kind: KIND_HEART, color: r() < 0.6 ? OVERLAY.pink : PAL.heart + 1, glowy: true,
        x, y, vx: (r() - 0.5) * 150, vy: -50 - r() * 120, drag: 1.4, lift: -18,
        size: 5 + r() * 7, rot: (r() - 0.5) * 0.6, vr: (r() - 0.5) * 0.8,
        life: 1.8 + r() * 1.5, alpha: 0, peak: 0.85,
      });
    }
  }

  burst(x, y) {
    this.hearts(x, y, 9);
    for (let i = 0; i < 16; i++) this.pollen(x, y, true);
  }

  /** c = { dt, state, flower, I, toView(xDev, yDev) → [x, y], viewScale } */
  update(c) {
    const { dt, state, flower, I } = c;
    const A = this.cfg.ambient;
    const calm = !state.reduced && !state.static && !state.trans && state.fade > 0.9;

    if (calm && state.open > 0.6) {
      this.pollenAcc += dt * A.pollenRate;
      while (this.pollenAcc > 1) {
        this.pollenAcc -= 1;
        if (this.list.length > A.pollenMax + 120) break;
        const an = flower.anthers[(Math.random() * flower.anthers.length) | 0];
        if (an.alpha < 0.5) continue;
        const k = ((an.S >> 1) * an.V) + (an.V >> 1);
        const [x, y] = c.toView(an.px[k], an.py[k]);
        this.pollen(x, y, false);
      }
      this.nextFall -= dt;
      if (this.nextFall <= 0) {
        this.nextFall = A.fallEvery[0] + Math.random() * (A.fallEvery[1] - A.fallEvery[0]);
        this.fall(c, A.fallCount);
      }
    }

    const list = this.list;
    let w = 0;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      p.age += dt;
      if (p.age >= p.life) continue;
      const u = p.age / p.life;
      p.alpha = p.peak * Math.min(1, u * 6) * Math.min(1, (1 - u) * 3);
      if (p.drag) {
        const d = Math.exp(-dt * p.drag);
        p.vx *= d;
        p.vy *= d;
      }
      p.vy += (p.lift || 0) * dt + (p.grav || 0) * dt;
      p.x += (p.vx + Math.sin(p.age * 1.3 + p.wob) * (p.flutter || 5)) * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      list[w++] = p;
    }
    list.length = w;
  }

  /** A few dozen phrases peel off near one petal's tip and drift down. */
  fall(c, n) {
    const { flower, I } = c;
    const petal = flower.petals[(Math.random() * flower.petals.length) | 0];
    const span = petal.end - petal.start;
    if (span < 10) return;
    const cx = Math.random() < 0.5 ? 1 : -1;
    const wind = 6 + Math.random() * 10;
    let made = 0;
    for (let tries = 0; tries < n * 12 && made < n; tries++) {
      const k = petal.start + ((Math.random() * span) | 0);
      if (I.kind[k] !== 0 || I.s[k] < 0.62 || I.alpha[k] < 0.05) continue;
      const [x, y] = c.toView(I.x[k], I.y[k]);
      this.add({
        kind: KIND_PHRASE, color: I.color[k], glowy: false,
        x, y, vx: wind * cx + (Math.random() - 0.5) * 6, vy: 6 + Math.random() * 8, grav: 2.5,
        drag: 0.05, flutter: 14, size: I.sizePx[k] / c.viewScale,
        rot: Math.atan2(I.cy[k], I.cx[k]), vr: (Math.random() - 0.5) * 0.5,
        life: 6 + Math.random() * 4, alpha: 0, peak: Math.min(1, I.alpha[k] * 1.1),
      });
      made++;
    }
  }
}
