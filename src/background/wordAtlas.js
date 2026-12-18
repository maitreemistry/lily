/**
 * Tiny word sprites ("reen", "mait", "loves") per colour and level of detail,
 * shelf-packed into one canvas. Stars and water rings are drawImage calls
 * from it; nothing calls fillText per frame.
 * idx(word, color, lod) → offset into rects: [sx, sy, sw, sh, w/px, h/px]
 */
export const WORDS = ['reen', 'mait', 'loves'];

export function buildWordAtlas(colors, lods, cfg) {
  const fam = cfg.font.family;
  const m = document.createElement('canvas').getContext('2d');
  const font = (px) => `italic 600 ${px}px ${fam}`;
  const entries = [];
  lods.forEach((px, l) => {
    m.font = font(px);
    const pad = Math.ceil(px * 0.25) + 1;
    WORDS.forEach((w, wi) => {
      const tw = Math.ceil(m.measureText(w).width + px * 0.06 * (w.length - 1));
      colors.forEach((c, ci) => entries.push({ w: tw + pad * 2, h: Math.ceil(px * 1.3) + pad * 2, pad, px, l, wi, ci, word: w }));
    });
  });
  const AW = 1024;
  let x = 0, y = 0, sh = 0;
  for (const e of [...entries].sort((a, b) => b.h - a.h)) {
    if (x + e.w > AW) {
      x = 0;
      y += sh + 1;
      sh = 0;
    }
    e.x = x;
    e.y = y;
    x += e.w + 1;
    sh = Math.max(sh, e.h);
  }
  const canvas = document.createElement('canvas');
  canvas.width = AW;
  canvas.height = y + sh + 1;
  const ctx = canvas.getContext('2d');
  ctx.textBaseline = 'alphabetic';
  const nW = WORDS.length, nC = colors.length, nL = lods.length;
  const rects = new Float32Array(nW * nC * nL * 6);
  for (const e of entries) {
    ctx.font = font(e.px);
    m.font = font(e.px);
    ctx.fillStyle = colors[e.ci];
    let cx = e.x + e.pad;
    const base = e.y + e.h * 0.5 + e.px * 0.2;
    for (const ch of e.word) {
      ctx.fillText(ch, cx, base);
      cx += m.measureText(ch).width + e.px * 0.06;
    }
    const ri = ((e.wi * nC + e.ci) * nL + e.l) * 6;
    rects.set([e.x, e.y, e.w, e.h, e.w / e.px, e.h / e.px], ri);
  }
  return {
    canvas, rects, nC, nL, lods,
    idx: (wi, ci, l) => ((wi * nC + ci) * nL + l) * 6,
    lodFor(px) {
      let l = 0;
      while (l < nL - 1 && lods[l] < px * 0.85) l++;
      return l;
    },
  };
}
