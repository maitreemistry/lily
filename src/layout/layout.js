import { veinOrder, PointHash } from './veins.js';
import { mulberry32, clamp } from '../geometry/math.js';

/** Grid cell + fractions for (s, v) inside an organ grid. */
export function gridLoc(o, s, v) {
  const fi = clamp(s) * (o.S - 1);
  let i = Math.floor(fi);
  if (i > o.S - 2) i = o.S - 2;
  const fj = (clamp(v, -1, 1) + 1) * 0.5 * (o.V - 1);
  let j = Math.floor(fj);
  if (j > o.V - 2) j = o.V - 2;
  return [i * o.V + j, fi - i, fj - j];
}

function samplePos(o, s, v, out) {
  const [idx, fs, fv] = gridLoc(o, s, v);
  const V = o.V, px = o.px, py = o.py;
  const fs1 = 1 - fs, fv1 = 1 - fv;
  out[0] = (px[idx] * fv1 + px[idx + 1] * fv) * fs1 + (px[idx + V] * fv1 + px[idx + V + 1] * fv) * fs;
  out[1] = (py[idx] * fv1 + py[idx + 1] * fv) * fs1 + (py[idx + V] * fv1 + py[idx + V + 1] * fv) * fs;
}

/**
 * Lay phrases end to end along an organ's veins (lines of constant v), in the
 * projected rest pose (art units, y down). Density is controlled by rejecting
 * any phrase whose sample points come within lineSpacing·size of another line.
 */
function layoutOrgan(o, fs, P, rnd, list) {
  if (o.veins === 'none') return;
  const S = o.S, V = o.V, px = o.px, py = o.py;
  let nV = 1;
  if (o.veins !== 'single') {
    let maxW = 0, sMax = 0.4;
    for (let i = 0; i < S; i++) {
      let len = 0;
      for (let j = 1; j < V; j++) {
        const a = i * V + j - 1;
        len += Math.hypot(px[a + 1] - px[a], py[a + 1] - py[a]);
      }
      if (len > maxW) {
        maxW = len;
        sMax = i / (S - 1);
      }
    }
    const minD = o.sizeAt(sMax, 0) * fs * P.lineSpacing;
    nV = Math.max(1, Math.floor((maxW * o.veinInset) / minD) + 1);
    if (nV % 2 === 0) nV += 1;
  }

  const order = veinOrder(nV);
  const hash = new PointHash(fs * 1.6 * P.lineSpacing);
  const NS = (S - 1) * 3 + 1;
  const xs = new Float32Array(NS), ys = new Float32Array(NS), ss = new Float32Array(NS), cum = new Float32Array(NS);
  const pt = [0, 0], p1 = [0, 0, 0], p2 = [0, 0, 0], q3 = [0, 0, 0];
  const tmp = [];

  const at = (a, out) => {
    let lo = 0, hi = NS - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (cum[m] <= a) lo = m;
      else hi = m;
    }
    const seg = cum[hi] - cum[lo];
    const t = seg > 0 ? (a - cum[lo]) / seg : 0;
    out[0] = xs[lo] + (xs[hi] - xs[lo]) * t;
    out[1] = ys[lo] + (ys[hi] - ys[lo]) * t;
    out[2] = ss[lo] + (ss[hi] - ss[lo]) * t;
  };

  for (let oi = 0; oi < order.length; oi++) {
    const vi = order[oi];
    let v = nV === 1 ? 0 : -1 + (2 * vi) / (nV - 1);
    const isEdge = vi === 0 || vi === nV - 1;
    if (!isEdge && nV > 2 && vi !== (nV - 1) >> 1) v += (rnd() - 0.5) * 0.45 * (2 / (nV - 1));
    v *= o.veinInset;

    for (let q = 0; q < NS; q++) {
      const s = o.s0 + ((o.s1 - o.s0) * q) / (NS - 1);
      samplePos(o, s, v, pt);
      xs[q] = pt[0];
      ys[q] = pt[1];
      ss[q] = s;
      cum[q] = q ? cum[q - 1] + Math.hypot(xs[q] - xs[q - 1], ys[q] - ys[q - 1]) : 0;
    }
    const total = cum[NS - 1];
    if (total < 1e-6) continue;

    let a = rnd() * o.sizeAt(0.3, v) * fs * P.aspect * 0.9;
    while (a < total) {
      at(a, q3);
      const size = o.sizeAt(q3[2], v) * fs;
      const pw = size * P.aspect;
      if (a + pw > total) break;
      const r = size * P.lineSpacing;
      const n = Math.max(2, Math.ceil(pw / (size * 0.8)) + 1);
      let ok = true;
      tmp.length = 0;
      for (let q = 0; q < n; q++) {
        at(a + (pw * q) / (n - 1), q3);
        if (hash.hit(q3[0], q3[1], oi, r)) {
          ok = false;
          break;
        }
        tmp.push(q3[0], q3[1]);
      }
      if (ok) {
        const mid = a + pw * 0.5;
        at(mid, q3);
        at(mid - size * 0.4, p1);
        at(mid + size * 0.4, p2);
        list.push({ s: q3[2], v, size, x: q3[0], y: q3[1], tx: p2[0] - p1[0], ty: p2[1] - p1[1], kind: 0 });
        for (let q = 0; q < tmp.length; q += 2) hash.insert(tmp[q], tmp[q + 1], oi);
        a += pw + P.gap * size;
      } else {
        a += size * 0.5;
      }
    }
  }
}

function organArea(o) {
  if (o.veins === 'none') return 0;
  const S = o.S, V = o.V, px = o.px, py = o.py;
  let A = 0;
  for (let i = 0; i < S - 1; i++)
    for (let j = 0; j < V - 1; j++) {
      const a = i * V + j, b = a + 1, c = a + V, d = c + 1;
      A += Math.abs((px[d] - px[a]) * (py[c] - py[b]) - (py[d] - py[a]) * (px[c] - px[b])) * 0.5;
    }
  return A;
}

/**
 * Build all instance buffers. The flower must already be posed at rest and
 * projected in art units (cam S = 1, origin 0). Iterates the global font
 * scale until the phrase count lands within tolerance of the target.
 */
export function buildLayout(flower, target, cfg, aspect) {
  const P = { lineSpacing: cfg.layout.lineSpacing, gap: cfg.layout.gap, aspect };
  const organs = flower.organs;
  let area = 0;
  for (const o of organs) area += organArea(o);
  let fs = Math.sqrt(area / (target * aspect * P.lineSpacing * 1.6));
  let lists = null, count = 0;
  for (let it = 0; it < 7; it++) {
    const rnd = mulberry32(cfg.seed);
    lists = organs.map((o) => {
      const l = [];
      layoutOrgan(o, fs, P, rnd, l);
      return l;
    });
    count = lists.reduce((n, l) => n + l.length, 0);
    if (Math.abs(count - target) / target < cfg.layout.fitTolerance) break;
    fs *= Math.pow(count / target, 0.5);
  }

  // speckle hearts on petals + stigma
  const rnd = mulberry32(cfg.seed + 99);
  const petals = organs.filter((o) => o.kind === 'petal');
  const hearts = Math.round(count * cfg.layout.heartFraction);
  for (const o of organs) {
    const n = o.kind === 'petal' ? Math.round((hearts / petals.length) * (o.inner ? 1.15 : 0.85)) : o.scatterCount || 0;
    const pt = [0, 0];
    for (let k = 0, tries = 0; k < n && tries < n * 20; tries++) {
      const sp = o.scatterPoint(rnd);
      if (!sp) continue;
      samplePos(o, sp.s, sp.v, pt);
      lists[o.index].push({
        s: sp.s, v: sp.v, size: fs * cfg.sizes.heart * (0.7 + rnd() * 0.5) * (o.kind === 'stigma' ? 0.8 : 1),
        x: pt[0], y: pt[1], tx: 1, ty: rnd() - 0.5, kind: 1,
      });
      k++;
    }
  }

  const total = lists.reduce((n, l) => n + l.length, 0);
  const I = allocInstances(total);
  I.phrases = count;
  I.fontScale = fs;
  const crnd = mulberry32(cfg.seed + 7);
  let k = 0;
  let yMin = Infinity;
  for (const l of lists) for (const it of l) yMin = Math.min(yMin, it.y);
  I.yMin = yMin;

  for (const o of organs) {
    o.start = k;
    for (const it of lists[o.index]) {
      const [gi, fsx, fvx] = gridLoc(o, it.s, it.v);
      I.organ[k] = o.index;
      I.gi[k] = gi;
      I.fs[k] = fsx;
      I.fv[k] = fvx;
      I.s[k] = it.s;
      I.v[k] = it.v;
      I.size[k] = it.size;
      I.kind[k] = it.kind;
      I.color[k] = o.colorAt(it.s, it.v, crnd, it.kind);
      I.baseA[k] = o.baseAlpha * (0.84 + 0.16 * crnd());
      I.rx[k] = it.x;
      I.ry[k] = it.y;
      // keep text upright: read left→right, vertical lines read bottom→top
      const tl = Math.hypot(it.tx, it.ty) || 1;
      const tx = it.tx / tl, ty = it.ty / tl;
      I.flip[k] = tx < -0.17 || (Math.abs(tx) <= 0.17 && ty > 0) ? 1 : 0;
      I.rank[k] = crnd();
      I.phase[k] = crnd();
      I.sx[k] = crnd();
      I.sy[k] = crnd();
      I.ang[k] = crnd() * Math.PI * 2;
      I.swr[k] = 0.12 + Math.pow(crnd(), 0.7) * 0.95;
      I.swa[k] = crnd() * Math.PI * 2;
      I.curve[k] = crnd() * 2 - 1;
      I.dur[k] = cfg.intro.durMin + crnd() * (cfg.intro.durMax - cfg.intro.durMin);
      k++;
    }
    o.end = k;
  }
  return I;
}

export function allocInstances(n) {
  const F = () => new Float32Array(n);
  return {
    n,
    organ: new Uint8Array(n),
    gi: new Uint16Array(n),
    fs: F(), fv: F(), s: F(), v: F(), size: F(),
    color: new Uint16Array(n),
    kind: new Uint8Array(n),
    flip: new Uint8Array(n),
    baseA: F(), rank: F(), phase: F(), rx: F(), ry: F(),
    stagger: F(), delay: F(), dur: F(),
    sx: F(), sy: F(), ang: F(), swr: F(), swa: F(), curve: F(),
    // per-frame
    x: F(), y: F(), cx: F(), cy: F(), alpha: F(), sizePx: F(), glow: F(),
    offX: F(), offY: F(), velX: F(), velY: F(), blend: F(),
  };
}
