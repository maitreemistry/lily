import { mulberry32, clamp, smoothstep, easeInOutSine } from '../geometry/math.js';

/**
 * A field of tiny words ("reen" / "mait") as stars, each on its own slow
 * twinkle sine, with depth-scaled parallax. Twelve slightly brighter stars in
 * the upper sky secretly sit on a heart curve; after a quiet spell (or when
 * the cursor rests near them) thin lines draw between them, hold, and fade.
 * All positions are in view space (css px before camera zoom).
 */
export class Starfield {
  constructor(cfg) {
    this.cfg = cfg;
    this.n = 0;
    this.cons = null;
    this.anim = null; // { t0 }
    this.lastEnd = -1e9;
    this.rest = { x: 0, y: 0, t: 0 };
  }

  generate(W, H, hz, count, nColors, avoid) {
    const rnd = mulberry32(this.cfg.seed + 501);
    const S = this.cfg.background.stars;
    const n = count;
    const F = () => new Float32Array(n);
    Object.assign(this, { x: F(), y: F(), size: F(), alpha: F(), freq: F(), phase: F(), depth: F() });
    this.word = new Uint8Array(n);
    this.color = new Uint8Array(n);
    let k = 0;
    for (let tries = 0; k < n && tries < n * 20; tries++) {
      const x = rnd() * W, y = rnd() * (hz - 4);
      if (rnd() < 0.65 * Math.pow(y / hz, 2)) continue; // thinner near the horizon glow
      const dx = x - avoid.x, dy = y - avoid.y;
      if (dx * dx + dy * dy < avoid.r * avoid.r) continue; // not on the moon
      this.x[k] = x;
      this.y[k] = y;
      const big = Math.pow(rnd(), 2.2);
      this.size[k] = S.size[0] + big * (S.size[1] - S.size[0]);
      this.alpha[k] = S.alpha[0] + (0.35 * rnd() + 0.65 * big) * (S.alpha[1] - S.alpha[0]);
      this.freq[k] = 0.25 + rnd() * 0.9;
      this.phase[k] = rnd() * 6.283;
      this.depth[k] = 0.25 + rnd() * 0.75;
      this.word[k] = rnd() < 0.5 ? 0 : 1;
      this.color[k] = Math.floor(rnd() * nColors);
      k++;
    }
    this.n = k;

    // the hidden heart: upper sky, away from the moon and the flower head
    const C = this.cfg.background.constellation;
    const portrait = H > W * 1.05;
    const cx = W * (portrait ? 0.76 : 0.8), cy = H * (portrait ? 0.1 : 0.2);
    const R = Math.min(W, H) * (portrait ? 0.0055 : 0.0062);
    const pts = [];
    for (let i = 0; i < C.count; i++) {
      const t = (i / C.count) * Math.PI * 2 + Math.PI; // start at the dip
      const hx = 16 * Math.pow(Math.sin(t), 3);
      const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
      pts.push({
        x: cx + hx * R + (rnd() - 0.5) * R * 0.7,
        y: cy + hy * R + (rnd() - 0.5) * R * 0.7,
        size: 2.3 + rnd() * 0.8,
        phase: rnd() * 6.28,
        word: rnd() < 0.5 ? 0 : 1,
      });
    }
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    this.cons = {
      pts,
      box: { x0: Math.min(...xs) - 40, x1: Math.max(...xs) + 40, y0: Math.min(...ys) - 40, y1: Math.max(...ys) + 40 },
    };
  }

  /** Idle / rest trigger for the constellation. p = pointer in view space. */
  update(t, lastInput, p, enabled) {
    const C = this.cfg.background.constellation;
    if (this.anim) {
      if (t - this.anim.t0 > C.draw + C.hold + C.fade) {
        this.anim = null;
        this.lastEnd = t;
      }
      return;
    }
    if (!enabled || !this.cons || t - this.lastEnd < C.cooldown) return;
    const b = this.cons.box;
    const inside = p.active && p.x > b.x0 && p.x < b.x1 && p.y > b.y0 && p.y < b.y1;
    if (inside) {
      if (Math.hypot(p.x - this.rest.x, p.y - this.rest.y) > 14) this.rest = { x: p.x, y: p.y, t };
      else if (t - this.rest.t > C.rest) this.anim = { t0: t };
    } else this.rest.t = t;
    if (t - lastInput > C.idle) this.anim = { t0: t };
  }

  get active() {
    return !!this.anim;
  }

  /** v = { zoom, offX, offY, dpr, tx, ty, W, H, sky } (W/H in device px) */
  draw(ctx, v, t, atlas, reduced) {
    const img = atlas.canvas, R = atlas.rects;
    const { zoom, offX, offY, dpr } = v;
    const par = this.cfg.background.stars.parallax;
    const twk = reduced ? 0 : 1;
    const Wd = v.W, Hd = v.H;
    for (let k = 0; k < this.n; k++) {
      const sz = this.size[k] * zoom * dpr;
      const d = this.depth[k];
      const x = ((this.x[k] + v.tx * par * d) * zoom + offX) * dpr;
      const y = ((this.y[k] + v.ty * par * d * 0.6) * zoom + offY) * dpr;
      if (x < -sz * 4 || x > Wd + sz * 4 || y < -sz * 2 || y > Hd + sz * 2) continue;
      const a = this.alpha[k] * (1 - twk * 0.45 * (0.5 + 0.5 * Math.sin(t * this.freq[k] + this.phase[k])));
      const ri = atlas.idx(this.word[k], this.color[k], atlas.lodFor(sz));
      const w = sz * R[ri + 4], h = sz * R[ri + 5];
      ctx.globalAlpha = a;
      ctx.drawImage(img, R[ri], R[ri + 1], R[ri + 2], R[ri + 3], x - w / 2, y - h / 2, w, h);
    }
    this.drawConstellation(ctx, v, t, atlas, reduced);
  }

  drawConstellation(ctx, v, t, atlas, reduced) {
    if (!this.cons) return;
    const C = this.cfg.background.constellation;
    const { zoom, offX, offY, dpr } = v;
    const par = this.cfg.background.stars.parallax;
    const img = atlas.canvas, R = atlas.rects;
    const pts = this.cons.pts.map((p) => [
      ((p.x + v.tx * par * 0.9) * zoom + offX) * dpr,
      ((p.y + v.ty * par * 0.55) * zoom + offY) * dpr,
    ]);
    const u = this.anim ? t - this.anim.t0 : -1;
    const env = u < 0 ? 0 : u < C.draw + C.hold ? 1 : 1 - smoothstep(C.draw + C.hold, C.draw + C.hold + C.fade, u);
    // the twelve stars themselves: a little brighter, brighter still while shown
    const ci = Math.min(2, atlas.nC - 1);
    this.cons.pts.forEach((p, i) => {
      const sz = p.size * zoom * dpr;
      const ri = atlas.idx(p.word, ci, atlas.lodFor(sz));
      const w = sz * R[ri + 4], h = sz * R[ri + 5];
      ctx.globalAlpha = Math.min(1, 0.62 + 0.3 * env - (reduced ? 0 : 0.12 * Math.sin(t * 0.6 + p.phase)));
      ctx.drawImage(img, R[ri], R[ri + 1], R[ri + 2], R[ri + 3], pts[i][0] - w / 2, pts[i][1] - h / 2, w, h);
    });
    if (env <= 0.002) return;
    const n = pts.length;
    const prog = clamp(u / C.draw) * n;
    ctx.save();
    ctx.globalAlpha = env;
    ctx.strokeStyle = v.sky.constellation;
    ctx.shadowColor = v.sky.constellationGlow;
    ctx.shadowBlur = 6 * dpr;
    ctx.lineWidth = Math.max(0.6, 0.75 * dpr * Math.sqrt(zoom));
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < n && i < prog; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      const f = easeInOutSine(Math.min(1, prog - i));
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f);
    }
    ctx.stroke();
    ctx.restore();
  }
}
