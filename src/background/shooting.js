/**
 * About once every 40 s a meteor crosses the upper sky and sheds the letters
 * of the phrase behind it, each fading over a second or so. View-space coords.
 */
export class ShootingStars {
  constructor(cfg) {
    this.cfg = cfg;
    const S = cfg.background.shooting;
    this.next = S.first[0] + Math.random() * (S.first[1] - S.first[0]);
    this.star = null;
    this.letters = [];
  }

  update(t, dt, W, hz, enabled) {
    const S = this.cfg.background.shooting;
    if (!this.star && enabled && t > this.next) {
      const dir = Math.random() < 0.5 ? 1 : -1;
      const ang = (18 + Math.random() * 16) * (Math.PI / 180);
      const x = W * (dir > 0 ? 0.12 + Math.random() * 0.4 : 0.48 + Math.random() * 0.4);
      const y = hz * (0.04 + Math.random() * 0.22);
      const len = W * (0.3 + Math.random() * 0.18);
      this.star = { x0: x, y0: y, dx: Math.cos(ang) * dir, dy: Math.sin(ang), len, d: 0, drop: 0, i: 0 };
      this.next = t + S.every[0] + Math.random() * (S.every[1] - S.every[0]);
    }
    const s = this.star;
    if (s) {
      s.d += S.speed * dt;
      const phrase = `${this.cfg.phrase} `;
      while (s.drop < Math.min(s.d, s.len)) {
        const ch = phrase[s.i++ % phrase.length];
        if (ch !== ' ')
          this.letters.push({ x: s.x0 + s.dx * s.drop, y: s.y0 + s.dy * s.drop, ch, t0: t, rot: Math.atan2(s.dy, s.dx) });
        s.drop += 11;
      }
      if (s.d > s.len + 120) this.star = null;
    }
    if (this.letters.length && t - this.letters[0].t0 > 0.95) this.letters = this.letters.filter((l) => t - l.t0 <= 0.95);
  }

  get active() {
    return !!this.star || this.letters.length > 0;
  }

  draw(ctx, v, t, color) {
    const { zoom, offX, offY, dpr } = v;
    const X = (x) => (x * zoom + offX) * dpr, Y = (y) => (y * zoom + offY) * dpr;
    if (this.letters.length) {
      ctx.font = `italic 600 ${7 * zoom * dpr}px ${this.cfg.font.family}`;
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const l of this.letters) {
        const u = Math.min(1, (t - l.t0) / 0.95);
        ctx.globalAlpha = 0.75 * (1 - u) * (1 - u);
        ctx.setTransform(1, 0, 0, 1, X(l.x), Y(l.y + u * 6));
        ctx.rotate(l.rot);
        ctx.fillText(l.ch, 0, 0);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    const s = this.star;
    if (s && s.d <= s.len) {
      const hx = X(s.x0 + s.dx * s.d), hy = Y(s.y0 + s.dy * s.d);
      const tail = Math.min(s.d, 110);
      const tx = X(s.x0 + s.dx * (s.d - tail)), ty = Y(s.y0 + s.dy * (s.d - tail));
      const g = ctx.createLinearGradient(tx, ty, hx, hy);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(1, color);
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = g;
      ctx.lineWidth = 1.3 * dpr;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(hx, hy, 1.4 * dpr, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
