/** Shared mutable app state. Plain object; modules read and write it. */
export function createState() {
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    t: 0,
    dt: 0,
    W: 0, //   css px
    H: 0,
    dpr: 1,
    themeName: 'night',
    reduced,
    static: false,
    open: 1, //         0 = bud, 1 = fully open
    holding: false, //  long-press / space held
    trans: null, //     { mode: 'intro' | 'dissolve', T }
    fade: 1,
    fadeTarget: 1,
    onFaded: null,
    camera: { zoom: 1, zoomTarget: 1, offX: 0, offY: 0, ax: 0, ay: 0, maxZoom: 10 },
    tilt: { x: 0, y: 0, tx: 0, ty: 0 },
    pointer: { x: -1e5, y: -1e5, active: false, type: 'mouse' }, // css px
    pulses: [], // { x, y (device px), age }
    hover: -1,
    lastInput: 0, //    time of the last pointer / key input (constellation idle)
    quality: 1,
  };
}
