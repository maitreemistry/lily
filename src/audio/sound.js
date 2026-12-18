/**
 * Generated ambience (Web Audio, no files): a soft detuned pad drifting through
 * D – Bm – G – A with a long synthetic reverb, plus sparse piano-like chimes on
 * a D-major pentatonic. Off by default; first toggle happens in a user gesture.
 */
const CHORDS = [
  [146.83, 220.0, 277.18, 329.63, 440.0],
  [123.47, 185.0, 246.94, 293.66, 369.99],
  [98.0, 196.0, 246.94, 293.66, 369.99],
  [110.0, 220.0, 277.18, 329.63, 392.0],
];
const PENTA = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66, 1318.51, 1479.98];

export class Sound {
  constructor() {
    this.ctx = null;
    this.on = false;
    this.timers = [];
  }

  ensure() {
    if (this.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    this.master.connect(comp).connect(ctx.destination);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.impulse(5, 2.4);
    const wet = ctx.createGain();
    wet.gain.value = 0.85;
    this.reverb.connect(wet).connect(this.master);
    this.dry = ctx.createGain();
    this.dry.gain.value = 0.45;
    this.dry.connect(this.master);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 820;
    lp.Q.value = 0.4;
    lp.connect(this.dry);
    lp.connect(this.reverb);

    this.voices = CHORDS[0].map((f, i) => {
      const g = ctx.createGain();
      g.gain.value = 0.028;
      g.connect(lp);
      const oscs = [
        ['sine', -6],
        ['triangle', 5],
      ].map(([type, det]) => {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = f;
        o.detune.value = det;
        o.connect(g);
        o.start();
        return o;
      });
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.05 + i * 0.017;
      const lg = ctx.createGain();
      lg.gain.value = 0.014;
      lfo.connect(lg).connect(g.gain);
      lfo.start();
      return { g, oscs };
    });
    this.chord = 0;
    return true;
  }

  impulse(sec, decay) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * sec);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  toggle() {
    if (this.on) this.stop();
    else this.start();
    return this.on;
  }

  start() {
    if (!this.ensure()) return;
    this.ctx.resume();
    this.on = true;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(0.6, now, 1.4);
    clearTimeout(this.suspendTimer);
    const chords = setInterval(() => this.nextChord(), 11000);
    this.timers.push(chords);
    const loop = () => {
      if (!this.on) return;
      this.chime(PENTA[(Math.random() * PENTA.length) | 0], 0.5 + Math.random() * 0.5);
      if (Math.random() < 0.35) this.chime(PENTA[(Math.random() * 5) | 0] / 2, 0.4, 0.18);
      this.timers.push(setTimeout(loop, 1600 + Math.random() * 3400));
    };
    this.timers.push(setTimeout(loop, 1200));
  }

  stop() {
    this.on = false;
    this.timers.forEach((t) => (clearInterval(t), clearTimeout(t)));
    this.timers = [];
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4);
    this.suspendTimer = setTimeout(() => !this.on && this.ctx.suspend(), 2600);
  }

  nextChord() {
    this.chord = (this.chord + 1) % CHORDS.length;
    const now = this.ctx.currentTime;
    CHORDS[this.chord].forEach((f, i) => this.voices[i].oscs.forEach((o) => o.frequency.setTargetAtTime(f, now, 2.2)));
  }

  chime(freq = PENTA[(Math.random() * PENTA.length) | 0], vel = 1, delay = 0) {
    if (!this.on || !this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.06 * vel, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3.4);
    g.connect(this.dry);
    g.connect(this.reverb);
    [
      [1, 'sine', 1],
      [2, 'sine', 0.22],
      [3.01, 'triangle', 0.06],
    ].forEach(([m, type, amp]) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq * m;
      const og = ctx.createGain();
      og.gain.value = amp;
      o.connect(og).connect(g);
      o.start(t);
      o.stop(t + 3.5);
    });
  }

  sparkle() {
    [0, 2, 4, 5, 7, 6].forEach((n, i) => this.chime(PENTA[n], 0.7, i * 0.12));
  }
}
