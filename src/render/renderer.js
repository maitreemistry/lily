import { OVERLAY } from './palette.js';
import { KIND_DOT } from './atlas.js';
import { drawThroat } from './throat.js';

/**
 * Canvas 2D renderer. Draw order per organ (back to front):
 *   1. body fill in the background colour (+ faint tint) → occludes what's behind
 *   2. its phrases as rotated atlas sprites
 *   3. additive overlay sprites for glowing phrases
 * then particles, then a cheap bloom (progressive downsample + additive upscale).
 */
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true, desynchronized: false });
    this.bloomCanvases = [0, 1, 2].map(() => document.createElement('canvas'));
    this.bloomCtx = this.bloomCanvases.map((c) => c.getContext('2d'));
    this.hasFilter = 'filter' in this.ctx;
    this.glowList = new Int32Array(1);
    this.drawn = 0;
    this.kind = 'canvas2d';
  }

  resize(wDev, hDev) {
    this.canvas.width = wDev;
    this.canvas.height = hDev;
    let w = wDev, h = hDev;
    for (const c of this.bloomCanvases) {
      w = Math.max(1, Math.ceil(w / 2));
      h = Math.max(1, Math.ceil(h / 2));
      c.width = w;
      c.height = h;
    }
  }

  setAtlas(atlas) {
    this.atlas = atlas;
  }

  /**
   * f: { organs (sorted), I, W, H, theme, quality, easter (0..1), fade,
   *      particles, drawExtras(ctx) }
   */
  draw(f) {
    const ctx = this.ctx;
    const { W, H, I, theme } = f;
    const A = this.atlas;
    const img = A.canvas, R = A.rects, nL = A.nL, lodPx = A.lodPx;
    const quality = f.quality;
    const fade = f.fade;
    const glowOp = theme.glowOp;
    const easter = f.easter;
    if (this.glowList.length < I.n) this.glowList = new Int32Array(I.n);
    const GL = this.glowList;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    let drawn = 0;
    let layer = -1;

    for (const o of f.organs) {
      if (o.layer !== layer) {
        layer = o.layer;
        if (layer === 3 && f.throat) {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          drawThroat(ctx, f.throat, f.throat.r, theme, f.throat.alpha);
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
        }
      }
      if (o.end <= o.start || o.alpha < 0.004) continue;
      // body fill
      const fa = o.fillAlpha * o.alpha * o.assembled * fade;
      if (fa > 0.01) {
        const ol = o.outline;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = fa;
        ctx.fillStyle = o.fillColor;
        ctx.beginPath();
        ctx.moveTo(ol[0], ol[1]);
        for (let q = 2; q < ol.length; q += 2) ctx.lineTo(ol[q], ol[q + 1]);
        ctx.closePath();
        ctx.fill();
      }

      let ng = 0;
      for (let k = o.start, e = o.end; k < e; k++) {
        if (I.rank[k] > quality) continue;
        const a = I.alpha[k] * fade;
        if (a < 0.012) continue;
        const sz = I.sizePx[k];
        const x = I.x[k], y = I.y[k];
        const m = sz * 9;
        if (x < -m || y < -m || x > W + m || y > H + m) continue;
        let l = 0;
        while (l < nL - 1 && lodPx[l] < sz * 0.85) l++;
        const ri = ((I.color[k] * 3 + I.kind[k]) * nL + l) * 6;
        const w = sz * R[ri + 4], h = sz * R[ri + 5];
        const c = I.cx[k], s = I.cy[k];
        ctx.globalAlpha = a > 1 ? 1 : a;
        ctx.setTransform(c, s, -s, c, x, y);
        ctx.drawImage(img, R[ri], R[ri + 1], R[ri + 2], R[ri + 3], -w * 0.5, -h * 0.5, w, h);
        drawn++;
        if (I.glow[k] > 0.03 || easter > 0.01) GL[ng++] = k;
      }

      if (ng) {
        ctx.globalCompositeOperation = glowOp;
        for (let q = 0; q < ng; q++) {
          const k = GL[q];
          const g = I.glow[k];
          const sz = I.sizePx[k] * (1 + g * 0.08);
          let l = 0;
          while (l < nL - 1 && lodPx[l] < sz * 0.85) l++;
          // pointer / pulse glow is pink; the easter egg washes everything rose-gold
          let col = OVERLAY.pink, ga = g * 0.85;
          if (easter > g) {
            col = OVERLAY.roseGold;
            ga = easter * 0.7;
          }
          const ri = ((col * 3 + I.kind[k]) * nL + l) * 6;
          const w = sz * R[ri + 4], h = sz * R[ri + 5];
          const c = I.cx[k], s = I.cy[k];
          ctx.globalAlpha = Math.min(1, ga * fade * Math.min(1, I.alpha[k] * 1.6 + 0.2));
          ctx.setTransform(c, s, -s, c, I.x[k], I.y[k]);
          ctx.drawImage(img, R[ri], R[ri + 1], R[ri + 2], R[ri + 3], -w * 0.5, -h * 0.5, w, h);
        }
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    this.drawn = drawn;

    // particles (pollen, hearts, loose phrases)
    if (f.particles) this.drawParticles(f.particles, f);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;

    const tb = performance.now();
    const bloomed = theme.bloom > 0 && quality > 0.72 && !f.noBloom;
    if (bloomed) this.bloom(theme.bloom * fade, W, H);
    if (f.reflection) this.reflect(f.reflection, W, H, bloomed);
    this.bloomMs = performance.now() - tb;
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  drawParticles(ps, f) {
    const ctx = this.ctx;
    const A = this.atlas;
    const img = A.canvas, R = A.rects, nL = A.nL, lodPx = A.lodPx;
    const { zoom, offX, offY, dpr } = f.view;
    const list = ps.list;
    if (!list.length) return;
    for (let pass = 0; pass < 2; pass++) {
      // pass 0: loose phrases (normal blend), pass 1: pollen & hearts (glow blend)
      ctx.globalCompositeOperation = pass ? f.theme.glowOp : 'source-over';
      for (const p of list) {
        const glowy = p.kind === KIND_DOT || p.glowy;
        if ((pass === 1) !== !!glowy) continue;
        const a = p.alpha * f.fade;
        if (a < 0.01) continue;
        const sz = p.size * zoom * dpr;
        const x = (p.x * zoom + offX) * dpr, y = (p.y * zoom + offY) * dpr;
        let l = 0;
        while (l < nL - 1 && lodPx[l] < sz * 0.85) l++;
        const ri = ((p.color * 3 + p.kind) * nL + l) * 6;
        const w = sz * R[ri + 4], h = sz * R[ri + 5];
        const c = Math.cos(p.rot), s = Math.sin(p.rot);
        ctx.globalAlpha = a > 1 ? 1 : a;
        ctx.setTransform(c, s, -s, c, x, y);
        ctx.drawImage(img, R[ri], R[ri + 1], R[ri + 2], R[ri + 3], -w * 0.5, -h * 0.5, w, h);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  /** Flipped, squashed, row-displaced copy of the lily below the horizon. */
  reflect(R, W, H, haveCopy) {
    const ctx = this.ctx;
    const c1 = this.bloomCanvases[0];
    if (!haveCopy) {
      const x1 = this.bloomCtx[0];
      x1.globalCompositeOperation = 'copy';
      x1.drawImage(this.canvas, 0, 0, c1.width, c1.height);
    }
    const sx = c1.width / W, sy = c1.height / H;
    const step = Math.max(2, Math.round(3 * R.dpr));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'destination-over';
    for (let y = Math.max(0, Math.ceil(R.hz)); y < H; y += step) {
      const dy = y - R.hz;
      const src = R.hz - (dy + step) / R.k;
      if (src + step / R.k < 0) break;
      const depth = Math.min(1, dy / Math.max(1, H - R.hz));
      const disp = Math.sin(dy * R.freq - R.t * 1.5) * R.amp * (0.35 + depth * 1.8);
      ctx.globalAlpha = Math.min(1, R.alpha * 1.8 * (1 - 0.55 * depth * depth));
      ctx.drawImage(c1, 0, Math.max(0, src) * sy, c1.width, (step / R.k) * sy, disp, y, W, step);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  bloom(strength, W, H) {
    const ctx = this.ctx;
    const [c1, c2, c3] = this.bloomCanvases;
    const [x1, x2, x3] = this.bloomCtx;
    x1.globalCompositeOperation = 'copy';
    x1.drawImage(this.canvas, 0, 0, c1.width, c1.height);
    x2.globalCompositeOperation = 'copy';
    x2.drawImage(c1, 0, 0, c2.width, c2.height);
    x3.globalCompositeOperation = 'copy';
    if (this.hasFilter) x3.filter = 'blur(2px)';
    x3.drawImage(c2, 0, 0, c3.width, c3.height);
    if (this.hasFilter) x3.filter = 'none';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = strength * 0.45;
    ctx.drawImage(c2, 0, 0, W, H);
    ctx.globalAlpha = strength;
    ctx.drawImage(c3, 0, 0, W, H);
  }
}
