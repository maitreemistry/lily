/**
 * Vein priority: midrib first, then the two margins, then recursive bisection.
 * Lines placed earlier claim space; later lines stop wherever they would come
 * closer than the minimum spacing. As veins converge at the base and the tip,
 * the minor ones terminate, which reproduces real lily venation.
 */
export function veinOrder(n) {
  if (n <= 1) return [0];
  const order = [];
  const seen = new Uint8Array(n);
  const push = (i) => {
    if (!seen[i]) {
      seen[i] = 1;
      order.push(i);
    }
  };
  const mid = (n - 1) >> 1;
  push(mid);
  push(0);
  push(n - 1);
  let intervals = [[0, mid], [mid, n - 1]];
  while (intervals.length) {
    const next = [];
    for (const [a, b] of intervals) {
      if (b - a < 2) continue;
      const m = (a + b) >> 1;
      push(m);
      next.push([a, m], [m, b]);
    }
    intervals = next;
  }
  for (let i = 0; i < n; i++) push(i);
  return order;
}

/** Spatial hash of sample points along already-placed phrases. */
export class PointHash {
  constructor(cell) {
    this.c = cell;
    this.inv = 1 / cell;
    this.m = new Map();
  }
  insert(x, y, id) {
    const k = (Math.floor(x * this.inv) + 30000) * 60000 + Math.floor(y * this.inv) + 30000;
    let a = this.m.get(k);
    if (!a) this.m.set(k, (a = []));
    a.push(x, y, id);
  }
  /** Any point from a different line within r? */
  hit(x, y, id, r) {
    const cx = Math.floor(x * this.inv), cy = Math.floor(y * this.inv);
    const r2 = r * r;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const a = this.m.get((cx + dx + 30000) * 60000 + cy + dy + 30000);
        if (!a) continue;
        for (let q = 0; q < a.length; q += 3) {
          if (a[q + 2] === id) continue;
          const ex = a[q] - x, ey = a[q + 1] - y;
          if (ex * ex + ey * ey < r2) return true;
        }
      }
    }
    return false;
  }
}
