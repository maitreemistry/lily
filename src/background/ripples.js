/**
 * Clicking the water sends out concentric rings made of words, flattened into
 * ellipses by the water's perspective. The same ripples feed the reflection
 * shader so the mirrored lily wobbles with them. View-space coords.
 */
export class WaterRipples {
  constructor(cfg) {
    this.cfg = cfg;
    this.list = [];
    this.uniform = new Float32Array(16);
  }

  add(x, y, t) {
    this.list.push({ x, y, t0: t });
    if (this.list.length > this.cfg.background.ripple.max) this.list.shift();
  }

  update(t) {
    const life = this.cfg.background.ripple.life;
    if (this.list.length && t - this.list[0].t0 > life + 1) this.list = this.list.filter((r) => t - r.t0 <= life + 1);
  }

  get active() {
    return this.list.length > 0;
  }

  /** vec4[4] for the shader: x, y, ring radius (device px), strength */
  uniforms(t, v) {
    const R = this.cfg.background.ripple;
    const u = this.uniform;
    u.fill(0);
    this.list.forEach((r, i) => {
      const age = t - r.t0;
      u[i * 4] = (r.x * v.zoom + v.offX) * v.dpr;
      u[i * 4 + 1] = (r.y * v.zoom + v.offY) * v.dpr;
      u[i * 4 + 2] = age * R.speed * v.zoom * v.dpr;
      u[i * 4 + 3] = Math.max(0, 1 - age / R.life);
    });
    return u;
  }

  draw(ctx, v, t, atlas, ci, hzDev) {
    const R = this.cfg.background.ripple;
    const img = atlas.canvas, A = atlas.rects;
    const { zoom, offX, offY, dpr } = v;
    for (const r of this.list) {
      const cx = (r.x * zoom + offX) * dpr, cy = (r.y * zoom + offY) * dpr;
      for (let ring = 0; ring < R.rings; ring++) {
        const age = t - r.t0 - ring * 0.32;
        if (age <= 0 || age > R.life) continue;
        const rx = age * R.speed * zoom * dpr, ry = rx * 0.27;
        const fade = (1 - age / R.life) * (1 - ring * 0.22);
        const sz = (2.6 + age * 0.9) * zoom * dpr;
        const n = Math.min(54, Math.max(6, Math.floor((Math.PI * (rx + ry)) / (sz * 3.2))));
        const l = atlas.lodFor(sz);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + ring * 0.4;
          const x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry;
          if (y < hzDev + 1) continue; // stay on the water
          const ri = atlas.idx(i % 3 === 1 ? 2 : i % 3 === 0 ? 1 : 0, ci, l);
          const w = sz * A[ri + 4], h = sz * A[ri + 5];
          const tx = -Math.sin(a) * rx, ty = Math.cos(a) * ry;
          let ang = Math.atan2(ty, tx);
          if (Math.cos(ang) < 0) ang += Math.PI;
          ctx.globalAlpha = fade * 0.55;
          const c = Math.cos(ang), s = Math.sin(ang);
          ctx.setTransform(c, s, -s * 0.6, c * 0.6, x, y);
          ctx.drawImage(img, A[ri], A[ri + 1], A[ri + 2], A[ri + 3], -w / 2, -h / 2, w, h);
        }
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
}
