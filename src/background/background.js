import { Starfield } from './stars.js';
import { Moon } from './moon.js';
import { ShootingStars } from './shooting.js';
import { WaterRipples } from './ripples.js';
import { buildWordAtlas } from './wordAtlas.js';
import { clearOf } from '../geometry/math.js';

/**
 * The background canvas behind the lily: sky gradient, moon / sun, word stars,
 * hidden constellation, shooting stars, horizon and dark water with word
 * ripples. Everything is a handful of gradient fills plus ~1 000 tiny
 * drawImage calls. When nothing moves (reduced motion, no camera change) the
 * frame is skipped entirely.
 */
export class Background {
  constructor(canvas, cfg) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.cfg = cfg;
    this.stars = new Starfield(cfg);
    this.moon = new Moon(cfg);
    this.shooting = new ShootingStars(cfg);
    this.ripples = new WaterRipples(cfg);
    this.key = '';
    this.ms = 0;
  }

  resize(W, H, dpr, comp, coarse) {
    this.W = W;
    this.H = H;
    this.dpr = dpr;
    this.comp = comp;
    this.coarse = coarse;
    this.canvas.width = Math.round(W * dpr);
    this.canvas.height = Math.round(H * dpr);
    const B = this.cfg.background;
    const portrait = comp.portrait;
    const M = B.moon;
    this.moonPos = { x: W * (portrait ? M.xPortrait : M.x), y: H * (portrait ? M.yPortrait : M.y) };
    this.moonR = portrait ? W * M.radiusPortrait : H * M.radius;
    this.built = false;
    this.key = '';
  }

  setTheme(theme) {
    this.theme = theme;
    this.sky = theme.sky;
    this.built = false;
    this.key = '';
  }

  ensureBuilt() {
    if (this.built) return;
    const B = this.cfg.background;
    const colors = [...this.sky.starColors, this.sky.ripple];
    this.rippleColor = colors.length - 1;
    this.atlas = buildWordAtlas(colors, B.starLods, this.cfg);
    const count = this.coarse ? B.stars.mobile : B.stars.desktop;
    this.stars.generate(this.W, this.comp.H, this.comp.hz, count, this.sky.starColors.length, {
      ...this.moonPos, r: this.moonR * 1.15,
    });
    this.moon.build(this.moonR, this.dpr, this.sky);
    this.built = true;
  }

  isWater(yView) {
    return yView > this.comp.hz + 2;
  }

  addRipple(x, y, t) {
    this.ripples.add(x, y, t);
  }

  /** Direction (unit, screen space) from the flower toward the moon. */
  lightDir() {
    const dx = this.moonPos.x - this.comp.ox, dy = this.moonPos.y - this.comp.oy;
    const l = Math.hypot(dx, dy) || 1;
    return [dx / l, dy / l];
  }

  update(state, dt) {
    this.ensureBuilt();
    const t = state.t;
    const motion = !state.reduced && !state.static;
    const p = state.pointer, cam = state.camera;
    this.stars.update(t, state.lastInput, {
      active: p.active, x: (p.x - cam.offX) / cam.zoom, y: (p.y - cam.offY) / cam.zoom,
    }, this.sky.stars);
    this.shooting.update(t, dt, this.W, this.comp.hz, motion && this.sky.stars && state.fade > 0.9);
    this.ripples.update(t);
  }

  draw(state) {
    const t0 = performance.now();
    const ctx = this.ctx;
    const cam = state.camera;
    const tilt = state.tilt;
    const motion = !state.reduced && !state.static;
    const animating = (motion && this.sky.stars) || this.stars.active || this.shooting.active || this.ripples.active;
    const key = `${cam.zoom.toFixed(4)}|${cam.offX.toFixed(2)}|${cam.offY.toFixed(2)}|${tilt.x.toFixed(3)}|${tilt.y.toFixed(3)}`;
    if (!animating && key === this.key) return;
    this.key = key;

    const dpr = this.dpr;
    const Wd = this.canvas.width, Hd = this.canvas.height;
    const v = { zoom: cam.zoom, offX: cam.offX, offY: cam.offY, dpr, tx: tilt.x, ty: tilt.y, W: Wd, H: Hd, sky: this.sky };
    const Y = (y) => (y * cam.zoom + cam.offY) * dpr;
    const hzDev = Y(this.comp.hz);
    const S = this.sky;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    // sky
    const g = ctx.createLinearGradient(0, Y(0), 0, hzDev);
    g.addColorStop(0, S.top);
    g.addColorStop(0.55, S.mid);
    g.addColorStop(1, S.low);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, Wd, Math.max(0, hzDev));

    this.moon.draw(ctx, v, this.moonPos);
    if (S.stars) {
      this.stars.draw(ctx, v, state.t, this.atlas, !motion);
      this.shooting.draw(ctx, v, state.t, S.shooting);
    }

    // water
    if (hzDev < Hd) {
      ctx.globalAlpha = 1;
      const w = ctx.createLinearGradient(0, hzDev, 0, Math.max(hzDev + 1, Y(this.comp.H)));
      w.addColorStop(0, S.waterTop);
      w.addColorStop(1, S.waterBottom);
      ctx.fillStyle = w;
      ctx.fillRect(0, hzDev, Wd, Hd - hzDev);
      // a faint moon glint on the water
      const mx = this.moon.screenPos(v, this.moonPos).x;
      const gl = ctx.createRadialGradient(mx, hzDev, 0, mx, hzDev, 160 * dpr * cam.zoom);
      gl.addColorStop(0, S.moon.halo);
      gl.addColorStop(1, clearOf(S.moon.halo));
      ctx.fillStyle = gl;
      ctx.save();
      ctx.translate(0, hzDev);
      ctx.scale(1, 0.22);
      ctx.translate(0, -hzDev);
      ctx.fillRect(mx - 160 * dpr * cam.zoom, hzDev, 320 * dpr * cam.zoom, 160 * dpr * cam.zoom);
      ctx.restore();
      this.ripples.draw(ctx, v, state.t, this.atlas, this.rippleColor, hzDev);
    }
    // horizon line
    if (hzDev > -4 && hzDev < Hd + 4) {
      const h = ctx.createLinearGradient(0, 0, Wd, 0);
      h.addColorStop(0, clearOf(S.horizon));
      h.addColorStop(0.5, S.horizon);
      h.addColorStop(1, clearOf(S.horizon));
      ctx.globalAlpha = 1;
      ctx.fillStyle = h;
      ctx.fillRect(0, hzDev - 0.5 * dpr, Wd, Math.max(1, 1 * dpr));
      ctx.globalAlpha = 0.35;
      ctx.fillRect(0, hzDev - 3 * dpr, Wd, 6 * dpr);
    }
    this.ms = performance.now() - t0;
  }
}
