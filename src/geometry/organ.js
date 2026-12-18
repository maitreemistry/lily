/**
 * An organ is a parametric surface P(s, v): s runs base → tip (0..1), v runs
 * edge → edge (-1..1). Each frame the organ fills an S×V grid of world points;
 * the flower projects them to screen, and every phrase instance bilinearly
 * interpolates its (s, v) inside that grid. Any deformation (unfurl, ripple,
 * hover lift, parallax) therefore carries the text along for free.
 */
export class Organ {
  constructor(o) {
    this.name = o.name;
    this.kind = o.kind;
    this.S = o.S;
    this.V = o.V;
    this.layer = o.layer ?? 0;
    this.zBias = o.zBias ?? 0;
    this.sizeMul = o.sizeMul ?? 1;
    this.baseAlpha = o.baseAlpha ?? 0.85;
    this.veins = o.veins ?? 'fan'; // 'fan' | 'single' | 'none'
    this.veinInset = o.veinInset ?? 0.965;
    this.s0 = o.s0 ?? 0.015;
    this.s1 = o.s1 ?? 0.985;
    this.fillTint = o.fillTint ?? 1; // multiplier on the theme's body tint
    this.fillAlpha = o.fillAlpha ?? 1;
    this.hoverable = !!o.hoverable;
    this.phase = o.phase ?? 0;
    this.tintSlot = o.tintSlot ?? 0; // palette slot used for the body tint

    const n = this.S * this.V;
    this.wx = new Float32Array(n);
    this.wy = new Float32Array(n);
    this.wz = new Float32Array(n);
    this.px = new Float32Array(n);
    this.py = new Float32Array(n);
    this.lit = new Float32Array(n).fill(1);
    this.outline = new Float32Array(this.S * 4);

    this.alpha = 1; //       organ-level visibility (stamens fade in the bud)
    this.dim = 1; //         rear petals are dimmer
    this.hover = 0; //       0..1 smoothed hover lift
    this.glowPulse = 0; //   brief glow when hovered
    this.assembled = 1; //   share of instances at home (hides the body fill mid-intro)
    this.avgZ = 0;
    this.start = 0;
    this.end = 0;
    this.fillColor = '#000';
    this.index = -1;
  }

  /** Write world-space points into wx/wy/wz. */
  build(_pose, _flower) {}

  sizeAt(_s, _v) {
    return this.sizeMul;
  }

  colorAt(_s, _v, _rnd, _kind) {
    return 0;
  }

  /** Random speckle position or null. */
  scatterPoint(_rnd) {
    return null;
  }

  /** Store a head-local point through the head matrix. */
  putLocal(k, M, P, x, y, z) {
    this.wx[k] = M[0] * x + M[1] * y + M[2] * z + P[0];
    this.wy[k] = M[3] * x + M[4] * y + M[5] * z + P[1];
    this.wz[k] = M[6] * x + M[7] * y + M[8] * z + P[2];
  }
}
