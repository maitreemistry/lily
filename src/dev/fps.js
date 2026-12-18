/** Dev-only FPS meter (also shown with ?fps in production builds). */
export class FpsMeter {
  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'fps';
    document.body.appendChild(this.el);
    this.frames = 0;
    this.acc = 0;
    this.work = 0;
    this.fps = 60;
  }
  tick(dt, workMs, info) {
    this.frames++;
    this.acc += dt;
    this.work += workMs;
    if (this.acc >= 0.5) {
      this.fps = this.frames / this.acc;
      const ms = this.work / this.frames;
      this.el.textContent = `${this.fps.toFixed(0)} fps  ${ms.toFixed(1)} ms/frame\n${info}`;
      this.frames = 0;
      this.acc = 0;
      this.work = 0;
    }
  }
}
