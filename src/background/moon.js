import { clearOf } from '../geometry/math.js';

/**
 * The moon (or the dawn sun): concentric rings of tiny text at ~10 % opacity
 * over a faint luminous disc, rendered once into a cache and softly defocused.
 * The halo is a single radial gradient drawn per frame.
 */
export class Moon {
  constructor(cfg) {
    this.cfg = cfg;
    this.cache = null;
  }

  build(radius, dpr, sky) {
    this.radius = radius;
    const res = dpr * 1.5; // headroom for zoom
    const R = Math.ceil(radius * res);
    const size = R * 2 + 8;
    const text = document.createElement('canvas');
    text.width = text.height = size;
    const t = text.getContext('2d');
    const c = size / 2;
    const M = sky.moon;

    const g = t.createRadialGradient(c - R * 0.18, c - R * 0.2, R * 0.05, c, c, R);
    g.addColorStop(0, M.disc);
    g.addColorStop(0.85, M.disc);
    g.addColorStop(1, clearOf(M.disc));
    t.fillStyle = g;
    t.beginPath();
    t.arc(c, c, R, 0, Math.PI * 2);
    t.fill();

    // concentric rings of the phrase
    const fs = Math.max(2.2, R * 0.07);
    t.font = `italic 600 ${fs}px ${this.cfg.font.family}`;
    t.fillStyle = M.text;
    t.textBaseline = 'middle';
    t.textAlign = 'center';
    const phrase = `${this.cfg.phrase} · `;
    const widths = {};
    for (const ch of phrase) widths[ch] = t.measureText(ch).width + fs * 0.08;
    let ring = 0;
    for (let rr = fs * 1.2; rr < R - fs * 0.6; rr += fs * 1.18, ring++) {
      t.globalAlpha = Math.min(1, M.textAlpha * 2.2 * (1 - 0.35 * (rr / R) * (rr / R)));
      let a = ring * 0.7;
      let i = ring * 3;
      const end = a + Math.PI * 2 - widths.m / rr;
      while (a < end) {
        const ch = phrase[i++ % phrase.length];
        const w = widths[ch];
        const am = a + w / (2 * rr);
        t.save();
        t.translate(c + Math.cos(am) * rr, c + Math.sin(am) * rr);
        t.rotate(am + Math.PI / 2);
        t.fillText(ch, 0, 0);
        t.restore();
        a += w / rr;
      }
    }

    // slightly defocused
    const cache = document.createElement('canvas');
    cache.width = cache.height = size;
    const x = cache.getContext('2d');
    if ('filter' in x) x.filter = `blur(${(0.55 * res).toFixed(2)}px)`;
    x.drawImage(text, 0, 0);
    this.cache = cache;
    this.res = res;
    this.halo = M.halo;
    this.haloSoft = M.halo.replace(/[\d.]+\)$/, (m) => `${(parseFloat(m) * 0.35).toFixed(3)})`);
  }

  screenPos(v, pos) {
    const par = this.cfg.background.moon.parallax;
    return {
      x: ((pos.x + v.tx * par) * v.zoom + v.offX) * v.dpr,
      y: ((pos.y + v.ty * par * 0.6) * v.zoom + v.offY) * v.dpr,
    };
  }

  draw(ctx, v, pos) {
    if (!this.cache) return;
    const { x, y } = this.screenPos(v, pos);
    const r = this.radius * v.zoom * v.dpr;
    const h = ctx.createRadialGradient(x, y, r * 0.7, x, y, r * 3.6);
    h.addColorStop(0, this.halo);
    h.addColorStop(0.35, this.haloSoft);
    h.addColorStop(1, clearOf(this.halo));
    ctx.globalAlpha = 1;
    ctx.fillStyle = h;
    ctx.fillRect(x - r * 3.6, y - r * 3.6, r * 7.2, r * 7.2);
    const s = (this.cache.width / this.res) * v.zoom * v.dpr;
    ctx.drawImage(this.cache, x - s / 2, y - s / 2, s, s);
  }
}
