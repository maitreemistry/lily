import { clamp, easeInOutCubic } from '../geometry/math.js';

/**
 * Intro: every phrase starts as a drifting particle somewhere on screen and
 * flows along a curved path to its home, stem first and petals last, while the
 * bud unfurls. Dissolve: phrases swirl out into a slow galaxy, then reassemble
 * from the stem up. The per-instance maths lives in render/frame.js; this file
 * owns the timelines.
 */
export function startIntro(state) {
  state.trans = { mode: 'intro', T: 0 };
  state.open = 0;
}

export function startDissolve(state, cfg) {
  if (state.trans) return false;
  if (state.reduced) {
    fadeThen(state, () => {});
    return true;
  }
  state.trans = { mode: 'dissolve', T: 0 };
  return true;
}

export function fadeThen(state, fn) {
  state.fadeTarget = 0;
  state.onFaded = () => {
    fn();
    state.fadeTarget = 1;
  };
}

export function replayBloom(state) {
  fadeThen(state, () => {
    state.trans = null;
    if (state.reduced) state.open = 1;
    else startIntro(state);
  });
}

export function dissolveDuration(cfg) {
  const D = cfg.dissolve;
  return D.hold + D.inSpread + 0.3 + D.in + 0.05;
}

export function updateTransitions(state, cfg, dt) {
  const k = 1 - Math.exp(-dt * (state.fadeTarget ? 4 : 9));
  state.fade += (state.fadeTarget - state.fade) * k;
  if (state.fadeTarget === 0 && state.fade < 0.02 && state.onFaded) {
    const fn = state.onFaded;
    state.onFaded = null;
    state.fade = 0;
    fn();
  }

  const tr = state.trans;
  if (!tr) return;
  tr.T += dt;
  if (tr.mode === 'intro') {
    const I = cfg.intro;
    state.open = easeInOutCubic(clamp((tr.T - I.openStart) / I.openDur));
    if (tr.T >= I.total) state.trans = null;
  } else if (tr.mode === 'dissolve') {
    if (tr.T >= dissolveDuration(cfg)) state.trans = null;
  }
}

/** Long-press / space: ease toward a bud, and back open on release. */
export function updateBud(state, cfg, dt) {
  if (state.trans && state.trans.mode === 'intro') return;
  const B = cfg.bud;
  const target = state.holding ? B.closed : 1;
  const rate = state.holding ? B.closeRate : B.openRate;
  state.open += (target - state.open) * (1 - Math.exp(-dt * rate));
}
