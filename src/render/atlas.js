/**
 * Pre-render the phrase (and a heart and a soft dot) once per palette colour
 * and per level of detail into one atlas canvas. At runtime every instance is
 * a single drawImage from this one texture, so the GPU can batch them; there
 * is no fillText per frame.
 *
 * rects layout: ((color * 3 + kind) * nL + lod) * 6 →
 *   [sx, sy, sw, sh, w/fontPx, h/fontPx]
 */
export const KIND_PHRASE = 0;
export const KIND_HEART = 1;
export const KIND_DOT = 2;

export function heartPath(ctx, cx, cy, s) {
  ctx.beginPath();
  ctx.moveTo(cx, cy + 0.42 * s);
  ctx.bezierCurveTo(cx - 0.12 * s, cy + 0.3 * s, cx - 0.52 * s, cy + 0.06 * s, cx - 0.5 * s, cy - 0.18 * s);
  ctx.bezierCurveTo(cx - 0.48 * s, cy - 0.42 * s, cx - 0.12 * s, cy - 0.5 * s, cx, cy - 0.22 * s);
  ctx.bezierCurveTo(cx + 0.12 * s, cy - 0.5 * s, cx + 0.48 * s, cy - 0.42 * s, cx + 0.5 * s, cy - 0.18 * s);
  ctx.bezierCurveTo(cx + 0.52 * s, cy + 0.06 * s, cx + 0.12 * s, cy + 0.3 * s, cx, cy + 0.42 * s);
  ctx.closePath();
}

export function measurePhrase(cfg) {
  const ctx = document.createElement('canvas').getContext('2d');
  const px = 100;
  ctx.font = `${cfg.font.style} 500 ${px}px ${cfg.font.family}`;
  const chars = [...cfg.phrase];
  let w = 0;
  for (const ch of chars) w += ctx.measureText(ch).width;
  w += cfg.font.letterSpacing * px * (chars.length - 1);
  return w / px; // phrase length in em
}

export function buildAtlas(colors, cfg) {
  const { lods, weights, width: AW } = cfg.atlas;
  const nL = lods.length;
  const nC = colors.length;
  const chars = [...cfg.phrase];
  const mctx = document.createElement('canvas').getContext('2d');
  const fontStr = (l) => `${cfg.font.style} ${weights[l]} ${lods[l]}px ${cfg.font.family}`;

  const meas = lods.map((px, l) => {
    mctx.font = fontStr(l);
    const ws = chars.map((c) => mctx.measureText(c).width);
    const sp = cfg.font.letterSpacing * px;
    return { ws, sp, total: ws.reduce((a, b) => a + b, 0) + sp * (chars.length - 1) };
  });

  const entries = [];
  for (let l = 0; l < nL; l++) {
    const px = lods[l];
    const pad = Math.ceil(px * 0.16) + 2;
    const pw = Math.ceil(meas[l].total) + pad * 2;
    const ph = Math.ceil(px * 1.25) + pad * 2;
    const hs = Math.ceil(px * 0.95) + pad * 2;
    for (let c = 0; c < nC; c++) {
      entries.push({ c, kind: KIND_PHRASE, l, w: pw, h: ph, pad });
      entries.push({ c, kind: KIND_HEART, l, w: hs, h: hs, pad });
      entries.push({ c, kind: KIND_DOT, l, w: hs, h: hs, pad });
    }
  }

  // shelf packing, tallest first
  const sorted = entries.slice().sort((a, b) => b.h - a.h);
  let x = 0, y = 0, shelfH = 0;
  for (const e of sorted) {
    if (x + e.w > AW) {
      x = 0;
      y += shelfH + 1;
      shelfH = 0;
    }
    e.x = x;
    e.y = y;
    x += e.w + 1;
    shelfH = Math.max(shelfH, e.h);
  }
  const AH = y + shelfH + 1;

  const canvas = document.createElement('canvas');
  canvas.width = AW;
  canvas.height = AH;
  const ctx = canvas.getContext('2d');
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const rects = new Float32Array(nC * 3 * nL * 6);

  for (const e of entries) {
    const px = lods[e.l];
    const col = colors[e.c];
    ctx.fillStyle = col;
    if (e.kind === KIND_PHRASE) {
      ctx.font = fontStr(e.l);
      const m = meas[e.l];
      let cx = e.x + e.pad;
      // baseline placed so the x-height band sits at the cell's centre
      const base = e.y + e.h * 0.5 + px * 0.2;
      for (let i = 0; i < chars.length; i++) {
        ctx.fillText(chars[i], cx, base);
        cx += m.ws[i] + m.sp;
      }
    } else if (e.kind === KIND_HEART) {
      heartPath(ctx, e.x + e.w / 2, e.y + e.h / 2, px * 0.95);
      ctx.fill();
    } else {
      const r = e.w / 2;
      const g = ctx.createRadialGradient(e.x + r, e.y + r, 0, e.x + r, e.y + r, r);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.25, col);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(e.x, e.y, e.w, e.h);
    }
    const ri = ((e.c * 3 + e.kind) * nL + e.l) * 6;
    rects[ri] = e.x;
    rects[ri + 1] = e.y;
    rects[ri + 2] = e.w;
    rects[ri + 3] = e.h;
    rects[ri + 4] = e.w / px;
    rects[ri + 5] = e.h / px;
  }

  return { canvas, rects, nL, lodPx: Float32Array.from(lods) };
}
