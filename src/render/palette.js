import { sampleRamp, desaturate, rgbCss, hexToRgb, mixRgb } from '../geometry/math.js';

// Fixed palette layout shared by every theme, so an instance's colour index
// never changes when the theme does; only the atlas is rebuilt.
export const PAL_COUNTS = {
  petal: 14,
  petalDesat: 14,
  stripe: 5,
  heart: 3,
  anther: 4,
  filament: 2,
  pistil: 3,
  green: 10,
  overlay: 4,
};

export const PAL = (() => {
  const o = {};
  let i = 0;
  for (const [k, n] of Object.entries(PAL_COUNTS)) {
    o[k] = i;
    i += n;
  }
  o.total = i;
  return o;
})();

export const OVERLAY = {
  pink: PAL.overlay,
  roseGold: PAL.overlay + 1,
  gold: PAL.overlay + 2,
  white: PAL.overlay + 3,
};

/** Returns { css: string[], rgb: number[][] } for a theme. */
export function buildPalette(theme) {
  const rgb = [];
  const petal = sampleRamp(theme.petal, PAL_COUNTS.petal);
  rgb.push(...petal);
  rgb.push(...petal.map((c) => desaturate(c, theme.desat.amount, theme.desat.darken)));
  rgb.push(...sampleRamp(theme.stripe, PAL_COUNTS.stripe));
  rgb.push(...sampleRamp(theme.heart, PAL_COUNTS.heart));
  rgb.push(...sampleRamp(theme.anther, PAL_COUNTS.anther));
  rgb.push(...sampleRamp(theme.filament, PAL_COUNTS.filament));
  rgb.push(...sampleRamp(theme.pistil, PAL_COUNTS.pistil));
  rgb.push(...sampleRamp(theme.green, PAL_COUNTS.green));
  rgb.push(...theme.overlay.map(hexToRgb));
  return { rgb, css: rgb.map(rgbCss) };
}

export function tintCss(bg, rgb, t) {
  return rgbCss(mixRgb(hexToRgb(bg), rgb, t));
}
