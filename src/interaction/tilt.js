import { clamp } from '../geometry/math.js';

/**
 * Parallax: the flower tilts a few degrees toward the mouse, or with device
 * orientation on phones (iOS needs a permission prompt inside a user gesture).
 */
export class Tilt {
  constructor(state) {
    this.state = state;
    this.orient = false;
    this.base = null;
    this.asked = false;
    this.onOrient = this.onOrient.bind(this);
  }

  fromPointer(x, y, W, H) {
    if (this.orient) return;
    this.state.tilt.tx = clamp((x / W) * 2 - 1, -1, 1);
    this.state.tilt.ty = clamp((y / H) * 2 - 1, -1, 1);
  }

  center() {
    if (this.orient) return;
    this.state.tilt.tx = 0;
    this.state.tilt.ty = 0;
  }

  /** Call from a user gesture. */
  async enableOrientation() {
    if (this.asked || typeof window.DeviceOrientationEvent === 'undefined') return;
    this.asked = true;
    try {
      const D = window.DeviceOrientationEvent;
      if (typeof D.requestPermission === 'function') {
        const r = await D.requestPermission();
        if (r !== 'granted') return;
      }
      window.addEventListener('deviceorientation', this.onOrient);
    } catch {
      /* permission denied or unsupported */
    }
  }

  onOrient(e) {
    if (e.gamma == null || e.beta == null) return;
    if (!this.base) this.base = { b: e.beta, g: e.gamma };
    this.orient = true;
    // slowly re-centre so the resting hand position becomes neutral
    this.base.b += (e.beta - this.base.b) * 0.004;
    this.base.g += (e.gamma - this.base.g) * 0.004;
    this.state.tilt.tx = clamp((e.gamma - this.base.g) / 25, -1, 1);
    this.state.tilt.ty = clamp((e.beta - this.base.b) / 25, -1, 1);
  }

  update(dt, rate) {
    const t = this.state.tilt;
    const k = 1 - Math.exp(-dt * rate);
    t.x += (t.tx - t.x) * k;
    t.y += (t.ty - t.y) * k;
  }
}
