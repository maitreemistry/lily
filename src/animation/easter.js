import { clamp, smoothstep, easeOutCubic } from '../geometry/math.js';

/**
 * Typing the secret word washes every phrase rose-gold for a few seconds and
 * a large hand-drawn heart writes itself and floats up from the flower.
 */
export class Easter {
  constructor(cfg) {
    this.word = cfg.easter.word;
    this.duration = cfg.easter.duration;
    this.buf = '';
    this.t0 = -100;
  }

  /** Feed a key; returns true when the word completes. */
  key(ch, now) {
    if (ch.length !== 1) return false;
    this.buf = (this.buf + ch.toLowerCase()).slice(-this.word.length);
    if (this.buf === this.word) {
      this.buf = '';
      this.t0 = now;
      return true;
    }
    return false;
  }

  env(now) {
    const u = now - this.t0;
    if (u < 0 || u > this.duration) return 0;
    return smoothstep(0, 0.5, u) * (1 - smoothstep(this.duration - 1.3, this.duration, u));
  }

  /** Draw in device px. c = centre (device), unit = css→device scale × size */
  draw(ctx, now, c, unit, color, glow) {
    const u = now - this.t0;
    if (u < 0 || u > this.duration) return;
    const p = u / this.duration;
    const write = easeOutCubic(clamp(u / 1.6));
    const alpha = smoothstep(0, 0.3, u) * (1 - smoothstep(this.duration - 1.4, this.duration, u));
    const s = unit * (0.85 + 0.25 * easeOutCubic(p));
    const x = c.x, y = c.y - unit * 1.1 * easeOutCubic(p);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.06 + Math.sin(u * 1.3) * 0.03);
    ctx.beginPath();
    // a single looping stroke, like a heart drawn with a pen: starts with a
    // small flourish, crosses itself at the bottom point
    ctx.moveTo(-0.08 * s, 0.5 * s);
    ctx.bezierCurveTo(0.02 * s, 0.38 * s, 0.03 * s, 0.4 * s, 0, 0.46 * s);
    ctx.bezierCurveTo(-0.2 * s, 0.28 * s, -0.62 * s, 0.02 * s, -0.56 * s, -0.24 * s);
    ctx.bezierCurveTo(-0.5 * s, -0.52 * s, -0.12 * s, -0.56 * s, 0.01 * s, -0.24 * s);
    ctx.bezierCurveTo(0.12 * s, -0.58 * s, 0.54 * s, -0.54 * s, 0.57 * s, -0.22 * s);
    ctx.bezierCurveTo(0.6 * s, 0.04 * s, 0.2 * s, 0.3 * s, -0.02 * s, 0.5 * s);
    ctx.bezierCurveTo(-0.06 * s, 0.54 * s, -0.1 * s, 0.6 * s, -0.12 * s, 0.64 * s);
    const len = 4.2 * s;
    ctx.setLineDash([len, len]);
    ctx.lineDashOffset = len * (1 - write);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.shadowColor = glow;
    ctx.shadowBlur = unit * 0.18;
    ctx.lineWidth = Math.max(1.5, unit * 0.022);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.lineWidth = Math.max(0.8, unit * 0.008);
    ctx.globalAlpha = alpha * 0.9;
    ctx.strokeStyle = '#fff6ee';
    ctx.stroke();
    ctx.restore();
  }
}
