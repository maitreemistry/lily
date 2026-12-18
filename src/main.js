import { CONFIG } from './config.js';
import { createState } from './state.js';
import { Scene, composition } from './scene.js';
import { clamp } from './geometry/math.js';
import { Renderer } from './render/renderer.js';
import { GLRenderer } from './render/glRenderer.js';
import { updateInstances } from './render/frame.js';
import { throatCenter } from './render/throat.js';
import { computePose, shimmerAmount } from './animation/idle.js';
import { startIntro, startDissolve, replayBloom, updateTransitions, updateBud } from './animation/transitions.js';
import { addPulse, updatePulses } from './animation/pulse.js';
import { Particles } from './animation/ambient.js';
import { Easter } from './animation/easter.js';
import { initGestures } from './interaction/gestures.js';
import { pickOrgan, updateHover } from './interaction/hover.js';
import { zoomAt, setZoom, panBy, resetZoom, updateCamera } from './interaction/zoom.js';
import { Tilt } from './interaction/tilt.js';
import { initControls } from './ui/controls.js';
import { Sound } from './audio/sound.js';
import { FpsMeter } from './dev/fps.js';
import { Background } from './background/background.js';
import { initMist, placeMist } from './background/mist.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('lily');
const hint = document.querySelector('.hint');
const caption = document.querySelector('.caption');
const state = createState();
state.static = params.has('static');
if (params.has('reduced')) state.reduced = true;

const overlay = document.getElementById('overlay');
const octx = overlay.getContext('2d');
const bg = new Background(document.getElementById('bg'), CONFIG);
const mistEl = document.querySelector('.mist');
let lastOrder = [];
const renderer = (!params.has('canvas') && GLRenderer.create(canvas)) || new Renderer(canvas);
const particles = new Particles(CONFIG);
const easter = new Easter(CONFIG);
const sound = new Sound();
const tilt = new Tilt(state);
const fps = params.has('fps') ? new FpsMeter() : null;
const coarse = matchMedia('(pointer: coarse)').matches;
let scene, theme;

// ── setup helpers ───────────────────────────────────────────────────────────
async function loadFonts() {
  const fam = CONFIG.font.family.split(',')[0];
  try {
    await Promise.race([
      Promise.all(
        [500, 600, 700].map((w) => document.fonts.load(`italic ${w} 20px ${fam}`, CONFIG.phrase)),
      ),
      new Promise((r) => setTimeout(r, 3000)),
    ]);
  } catch {
    /* fall back to Georgia italic */
  }
}

function deviceTarget() {
  const n = Number(params.get('n'));
  if (n) return clamp(n, 1000, 10000);
  const m = Math.min(screen.width, screen.height);
  if (coarse && m < 820) return CONFIG.count.mobile;
  if (coarse) return CONFIG.count.tablet;
  return CONFIG.count.desktop;
}

function makeGrain() {
  // sparse translucent specks (not opaque grey noise) so the ink stays deep
  const make = (rgb) => {
    const c = document.createElement('canvas');
    c.width = c.height = 180;
    const x = c.getContext('2d');
    const img = x.createImageData(180, 180);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random();
      img.data[i] = rgb;
      img.data[i + 1] = rgb;
      img.data[i + 2] = rgb;
      img.data[i + 3] = v > 0.55 ? (v - 0.55) * 2.2 * 255 : 0;
    }
    x.putImageData(img, 0, 0);
    return `url(${c.toDataURL()})`;
  };
  const root = document.documentElement.style;
  root.setProperty('--grain-light', make(255));
  root.setProperty('--grain-dark', make(40));
}

function applyTheme(name) {
  state.themeName = name;
  theme = CONFIG.themes[name];
  document.documentElement.dataset.theme = name === 'morning' ? 'morning' : '';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.themeColor);
  renderer.setAtlas(scene.setTheme(theme));
  bg.setTheme(theme);
}

function resize(initial) {
  state.W = innerWidth;
  state.H = innerHeight;
  state.dpr = Math.min(window.devicePixelRatio || 1, CONFIG.maxDpr);
  renderer.resize(Math.round(state.W * state.dpr), Math.round(state.H * state.dpr));
  overlay.width = Math.round(state.W * state.dpr);
  overlay.height = Math.round(state.H * state.dpr);
  const comp = composition(state.W, state.H, CONFIG);
  const target = deviceTarget();
  if (initial || Math.abs(comp.yBottom - scene.comp.yBottom) > 0.12 || target !== scene.target) {
    scene.relayout(comp, target);
    particles.clear();
  } else {
    scene.comp = comp;
  }
  bg.resize(state.W, state.H, state.dpr, scene.comp, coarse);
  const cssFont = scene.I.fontScale * comp.scale;
  state.camera.maxZoom = clamp(CONFIG.zoom.maxCssFont / cssFont, 4, 18);
  updateCamera(state.camera, 0, state.W, state.H, 1);
}

function showHint(text, ms) {
  hint.textContent = text;
  hint.classList.add('show');
  clearTimeout(showHint.t);
  showHint.t = setTimeout(() => hint.classList.remove('show'), ms);
}

// ── input ───────────────────────────────────────────────────────────────────
function bindInput() {
  const cam = state.camera;
  const p = state.pointer;
  let pinchZ = 1;
  const toView = (x, y) => [(x - cam.offX) / cam.zoom, (y - cam.offY) / cam.zoom];

  initGestures(
    canvas,
    {
      move(x, y, type, down) {
        state.lastInput = state.t;
        p.x = x;
        p.y = y;
        p.type = type;
        p.active = type === 'mouse' || down;
        tilt.fromPointer(x, y, state.W, state.H);
      },
      leave() {
        p.active = false;
        tilt.center();
      },
      tap(x, y) {
        state.lastInput = state.t;
        if (state.trans?.mode === 'intro') return;
        const [vx, vy] = toView(x, y);
        if (bg.isWater(vy) && pickOrgan(lastOrder, x * state.dpr, y * state.dpr) < 0) {
          if (!state.reduced) bg.addRipple(vx, vy, state.t);
          sound.chime(293.66 * (1 + Math.floor(Math.random() * 3) * 0.5), 0.5);
          return;
        }
        addPulse(state, x * state.dpr, y * state.dpr);
        if (!state.reduced) particles.burst(...toView(x, y));
        sound.chime(undefined, 0.8);
      },
      doubleTap() {
        if (startDissolve(state, CONFIG)) sound.sparkle();
      },
      holdStart() {
        state.holding = true;
      },
      holdEnd() {
        state.holding = false;
      },
      zoom(f, x, y) {
        state.lastInput = state.t;
        zoomAt(cam, f, x, y);
        if (cam.zoomTarget > 2.5) hint.classList.remove('show');
      },
      pinch(scale, x, y, start) {
        if (start) pinchZ = cam.zoomTarget;
        else setZoom(cam, pinchZ * scale, x, y);
      },
      pan(dx, dy) {
        if (cam.zoom > 1.01) panBy(cam, dx, dy, state.W, state.H);
      },
      key(ch) {
        state.lastInput = state.t;
        if (easter.key(ch, state.t)) {
          sound.sparkle();
          const h = throatCenter(scene.flower);
          if (!state.reduced) particles.hearts(...toView(h.x / state.dpr, h.y / state.dpr), 14);
        }
      },
      escape() {
        resetZoom(cam, state.W, state.H);
      },
      gesture() {
        if (coarse) tilt.enableOrientation();
      },
    },
    CONFIG,
    () => cam.zoom > 1.01,
  );

  initControls({
    onSound: () => sound.toggle(),
    onTheme: () => {
      applyTheme(state.themeName === 'night' ? 'morning' : 'night');
      return state.themeName === 'morning';
    },
    onReplay: () => {
      resetZoom(cam, state.W, state.H);
      replayBloom(state);
    },
  });

  let rt;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => resize(false), 150);
  });
}

// ── frame loop ──────────────────────────────────────────────────────────────
const pose = {};
const drawFrame = {};
let last = performance.now();
let prevHover = -1;
const perf = { acc: 0, frames: 0, settle: 2 };

function setDims(fl) {
  let z0 = Infinity, z1 = -Infinity;
  for (const p of fl.petals) {
    z0 = Math.min(z0, p.avgZ);
    z1 = Math.max(z1, p.avgZ);
  }
  for (const p of fl.petals) p.dim = 0.76 + 0.24 * ((p.avgZ - z0) / (z1 - z0 || 1));
  for (const l of fl.leaves) l.dim = 0.86 + 0.14 * clamp(l.avgZ * 2 + 0.5);
}

function frame(now) {
  requestAnimationFrame(frame);
  const work0 = performance.now();
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.05) dt = 0.05;
  if (dt <= 0) dt = 0.001;
  state.t += dt;
  state.dt = dt;

  const cam = state.camera;
  const fl = scene.flower;
  const I = scene.I;
  const comp = scene.comp;
  const dpr = state.dpr;

  updateTransitions(state, CONFIG, dt);
  updateBud(state, CONFIG, dt);
  updatePulses(state, CONFIG, dt);
  updateCamera(cam, dt, state.W, state.H, CONFIG.zoom.smoothing);
  tilt.update(dt, CONFIG.parallax.smoothing);

  computePose(state, CONFIG, pose);
  fl.update(pose);
  const pc = {
    OX: (comp.ox * cam.zoom + cam.offX) * dpr,
    OY: (comp.oy * cam.zoom + cam.offY) * dpr,
    S: comp.scale * cam.zoom * dpr,
    F: CONFIG.composition.perspective,
  };
  fl.project(pc);
  fl.light();
  setDims(fl);
  const order = fl.organs
    .slice()
    .sort((a, b) => a.layer - b.layer || a.avgZ + a.zBias - (b.avgZ + b.zBias));

  lastOrder = order;
  const p = state.pointer;
  const hov = p.active && p.type === 'mouse' && !state.trans ? pickOrgan(order, p.x * dpr, p.y * dpr) : -1;
  updateHover(fl.organs, hov, prevHover, dt);
  if (hov !== prevHover) {
    canvas.style.cursor = hov >= 0 ? 'pointer' : '';
    if (hov >= 0) sound.chime(undefined, 0.25);
    prevHover = hov;
  }

  const tGeo = performance.now();
  const head = throatCenter(fl);
  updateInstances(I, order, {
    t: state.t, dt, dpr, W: canvas.width, H: canvas.height, S: pc.S, cfg: CONFIG,
    pointer: { x: p.x * dpr, y: p.y * dpr, active: p.active && !state.trans },
    pulses: state.pulses, trans: state.trans, shimmer: shimmerAmount(state, CONFIG),
    head, minWH: Math.min(canvas.width, canvas.height), alphaMul: theme.alphaMul,
  });

  particles.update({
    dt, state, flower: fl, I, viewScale: dpr * cam.zoom,
    toView: (x, y) => [(x / dpr - cam.offX) / cam.zoom, (y / dpr - cam.offY) / cam.zoom],
  });

  let assembled = 0;
  for (const pt of fl.petals) assembled += pt.assembled;
  assembled /= fl.petals.length;

  const f = drawFrame;
  f.organs = order;
  f.I = I;
  f.W = canvas.width;
  f.H = canvas.height;
  f.theme = theme;
  f.quality = state.quality;
  f.easter = easter.env(state.t);
  f.fade = state.fade;
  f.particles = particles;
  f.noBloom = params.has('nobloom');
  f.view = { zoom: cam.zoom, offX: cam.offX, offY: cam.offY, dpr };
  f.throat = { x: head.x, y: head.y, r: pc.S * 0.24, alpha: assembled * state.fade * (0.35 + 0.65 * state.open) };
  // the glow leans toward the moon, the key light
  const ld = bg.lightDir();
  const ls = CONFIG.background.lightShift * dpr * cam.zoom;
  f.bloomShift = [ld[0] * ls, ld[1] * ls];
  const R = theme.sky.reflection;
  f.reflection = params.has('noreflect')
    ? null
    : {
        hz: (comp.hz * cam.zoom + cam.offY) * dpr,
        k: comp.reflK,
        alpha: R.alpha * state.fade,
        t: state.reduced || state.static ? 0 : state.t,
        amp: (state.reduced ? 1.2 : 3.2) * dpr * Math.sqrt(cam.zoom),
        freq: CONFIG.background.reflection.freq / (dpr * cam.zoom),
        dpr: dpr * cam.zoom,
        tint: R.tint,
        ripples: bg.ripples.uniforms(state.t, { zoom: cam.zoom, offX: cam.offX, offY: cam.offY, dpr }),
      };
  const tBg = performance.now();
  bg.update(state, dt);
  bg.draw(state);
  placeMist(mistEl, comp.hz, cam);
  const bgMs = performance.now() - tBg;
  const tUpd = performance.now();
  renderer.draw(f);
  const tDraw = performance.now();
  drawOverlay(head, comp.scale * cam.zoom * dpr * 0.62);

  const workMs = performance.now() - work0;
  adaptQuality(dt);
  if (fps) {
    fps.tick(
      dt,
      workMs,
      `${I.phrases} phrases · ${renderer.drawn} drawn\nzoom ${cam.zoom.toFixed(2)} · q ${state.quality.toFixed(2)} · dpr ${dpr}`,
    );
  }
  const L = window.__lily;
  L.fps = fps ? fps.fps : undefined;
  L.workMs = workMs;
  L.quality = state.quality;
  L.drawn = renderer.drawn;
  L.ms = { geo: tGeo - work0, upd: tUpd - tGeo, draw: tDraw - tUpd, bloom: renderer.bloomMs, bg: bgMs };
}

/** The hand-drawn easter heart lives on a 2D overlay canvas (both renderers). */
let overlayDirty = false;
function drawOverlay(head, unit) {
  const active = f_easterActive();
  if (!active && !overlayDirty) return;
  octx.setTransform(1, 0, 0, 1, 0, 0);
  octx.clearRect(0, 0, overlay.width, overlay.height);
  overlayDirty = active;
  if (active) easter.draw(octx, state.t, head, unit, theme.overlay[1], theme.overlay[0]);
}
const f_easterActive = () => state.t - easter.t0 >= 0 && state.t - easter.t0 <= easter.duration;

/** Thin the instance set (uniformly, by random rank) if frames run long. */
function adaptQuality(dt) {
  if (state.trans || document.visibilityState !== 'visible') return;
  perf.acc += dt;
  perf.frames++;
  if (perf.acc < 2) return;
  const avg = perf.frames / perf.acc;
  perf.acc = 0;
  perf.frames = 0;
  if (perf.settle > 0) {
    perf.settle--;
    return;
  }
  if (avg < 50 && state.quality > 0.55) {
    state.quality = Math.max(0.55, state.quality - 0.1);
    console.info(`[lily] ${avg.toFixed(0)} fps → quality ${state.quality.toFixed(2)}`);
  }
}

// ── boot ────────────────────────────────────────────────────────────────────
async function boot() {
  makeGrain();
  initMist(mistEl);
  await loadFonts();
  scene = new Scene(CONFIG);
  resize(true);
  applyTheme(params.get('theme') === 'morning' ? 'morning' : 'night');
  bindInput();
  window.__lily = {
    ready: true, renderer: renderer.kind, phrases: scene.I.phrases, total: scene.I.n, layoutMs: scene.layoutMs,
    cssFont: scene.I.fontScale * scene.comp.scale, state, bg,
  };
  if (state.reduced || state.static) state.open = 1;
  else startIntro(state);
  last = performance.now();
  requestAnimationFrame(frame);
  setTimeout(() => caption.classList.add('show'), state.reduced ? 300 : 2600);
  setTimeout(
    () => showHint(coarse ? 'pinch to look closer · hold to close' : 'scroll to look closer · hold space to close', 6500),
    state.reduced ? 1500 : 5200,
  );
}

boot();
