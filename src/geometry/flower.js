import { Petal } from './petal.js';
import { Filament, Anther, Style, Stigma } from './stamen.js';
import { Stem } from './stem.js';
import { Leaf } from './leaf.js';
import { m3, DEG, lerp, mulberry32 } from './math.js';

const LIGHT = (() => {
  const l = [-0.62, 0.58, 0.53]; // toward the moon, upper left
  const n = Math.hypot(...l);
  return l.map((x) => x / n);
})();

/**
 * Assembles every organ, poses the head, applies the global sway / breathing /
 * parallax transform, projects to screen and computes soft lighting.
 */
export class Flower {
  constructor(cfg) {
    const L = cfg.lily;
    const rnd = mulberry32(cfg.seed * 7 + 3);
    const jit = (a) => (rnd() * 2 - 1) * a;
    this.cfg = cfg;
    this.headM = m3.ident();
    this.headP = [0, 0, 0];
    this.yBottom = -2.4;
    this.organs = [];
    const add = (o) => {
      o.index = this.organs.length;
      this.organs.push(o);
      return o;
    };

    this.stem = add(new Stem(L.stem));
    this.leaves = L.leaves.map((c, idx) => add(new Leaf({ ...c, idx }, this.stem)));

    this.petals = [];
    for (const inner of [false, true]) {
      const p = inner ? L.inner : L.outer;
      for (let k = 0; k < 3; k++) {
        this.petals.push(
          add(
            new Petal({
              name: `${inner ? 'inner' : 'outer'}${k}`,
              inner,
              phi: p.phi0 + k * 120 + jit(6),
              length: p.length * (1 + jit(0.04)),
              width: p.width * (1 + jit(0.06)),
              th0: p.th0 + jit(4),
              thTip: p.thTip + jit(6),
              wave: p.wave,
              waveFreq: p.waveFreq * (1 + jit(0.12)),
              wavePhase: rnd() * 6.28,
              edgeRipple: p.edgeRipple,
              r0: L.throatRadius,
              seed: rnd() * 10,
              phase: rnd() * 6.28,
            }),
          ),
        );
      }
    }

    this.filaments = [];
    this.anthers = [];
    const sc = L.stamen;
    for (let k = 0; k < sc.count; k++) {
      const f = add(
        new Filament({
          phi: 30 + k * 60 + jit(12), length: sc.length * (1 + jit(0.08)),
          th0: sc.th0 + jit(5), thTip: sc.thTip + jit(8), width: sc.width, phase: rnd(),
        }),
      );
      this.filaments.push(f);
      this.anthers.push(
        add(new Anther({ antherLength: sc.antherLength * (1 + jit(0.1)), antherWidth: sc.antherWidth, swing: jit(0.5), phase: rnd() }, f)),
      );
    }
    this.style = add(new Style(L.pistil));
    this.stigma = add(new Stigma(L.pistil, this.style));
  }

  /** Pose everything for this frame (scene units, y up, z toward viewer). */
  update(pose) {
    const L = this.cfg.lily;
    const tilt = lerp(L.budTilt, L.openTilt, pose.open) * DEG;
    this.headM = m3.mul(
      m3.rotY(pose.headYaw),
      m3.mul(m3.rotX(-tilt + pose.headPitch), m3.rotZ(L.roll * DEG)),
    );
    for (const o of this.organs) o.build(pose, this);
    this.applyGlobal(pose);
  }

  applyGlobal(pose) {
    const { swayAngle: a, breathe: b, viewYaw, viewPitch } = pose;
    if (!a && b === 1 && !viewYaw && !viewPitch) return;
    const Rv = m3.mul(m3.rotY(viewYaw), m3.rotX(viewPitch));
    const Rz = m3.rotZ(a);
    const R = m3.mul(Rv, Rz).map((x) => x * b);
    // sway pivots about the stem base
    const py = this.yBottom;
    const rp = m3.apply(Rz, 0, py, 0);
    const tr = m3.apply(Rv, -rp[0], py - rp[1], -rp[2]).map((x) => x * b);
    for (const o of this.organs) {
      const X = o.wx, Y = o.wy, Z = o.wz;
      for (let k = 0, n = X.length; k < n; k++) {
        const x = X[k], y = Y[k], z = Z[k];
        X[k] = R[0] * x + R[1] * y + R[2] * z + tr[0];
        Y[k] = R[3] * x + R[4] * y + R[5] * z + tr[1];
        Z[k] = R[6] * x + R[7] * y + R[8] * z + tr[2];
      }
    }
  }

  /** cam = { OX, OY, S, F }: screen = O + (x, -y)·S·F/(F − z) */
  project(cam) {
    const { OX, OY, S, F } = cam;
    for (const o of this.organs) {
      const X = o.wx, Y = o.wy, Z = o.wz, PX = o.px, PY = o.py;
      let zs = 0;
      const n = X.length;
      for (let k = 0; k < n; k++) {
        const z = Z[k];
        const p = (F / (F - z)) * S;
        PX[k] = OX + X[k] * p;
        PY[k] = OY - Y[k] * p;
        zs += z;
      }
      o.avgZ = zs / n;
      // outline: v = -1 edge base→tip, then v = +1 edge tip→base
      const Sg = o.S, V = o.V, out = o.outline;
      let q = 0;
      for (let i = 0; i < Sg; i++) {
        const k = i * V;
        out[q++] = PX[k];
        out[q++] = PY[k];
      }
      for (let i = Sg - 1; i >= 0; i--) {
        const k = i * V + V - 1;
        out[q++] = PX[k];
        out[q++] = PY[k];
      }
    }
  }

  /** Two-sided soft light from the upper left front. */
  light() {
    const [lx, ly, lz] = LIGHT;
    for (const o of this.organs) {
      const S = o.S, V = o.V, X = o.wx, Y = o.wy, Z = o.wz, out = o.lit;
      for (let i = 0; i < S; i++) {
        const i0 = i > 0 ? i - 1 : i, i1 = i < S - 1 ? i + 1 : i;
        for (let j = 0; j < V; j++) {
          const j0 = j > 0 ? j - 1 : j, j1 = j < V - 1 ? j + 1 : j;
          const a = i1 * V + j, b = i0 * V + j, c = i * V + j1, d = i * V + j0;
          const ux = X[a] - X[b], uy = Y[a] - Y[b], uz = Z[a] - Z[b];
          const vx = X[c] - X[d], vy = Y[c] - Y[d], vz = Z[c] - Z[d];
          const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
          const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
          const dd = Math.abs((nx * lx + ny * ly + nz * lz) / nl);
          out[i * V + j] = 0.7 + 0.3 * dd;
        }
      }
    }
  }
}
