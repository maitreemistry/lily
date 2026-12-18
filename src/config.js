// ─────────────────────────────────────────────────────────────────────────────
//  All tunables live here: phrase, counts, geometry, colours, motion, input.
// ─────────────────────────────────────────────────────────────────────────────

export const CONFIG = {
  phrase: 'mait loves reen',
  seed: 1402,

  // How many copies of the phrase form the flower (hearts/speckles are extra).
  count: { desktop: 8000, tablet: 5000, mobile: 2500 },
  maxDpr: 2,

  font: {
    family: "'Cormorant Garamond', 'Playfair Display', Georgia, serif",
    style: 'italic',
    letterSpacing: 0.12, // em
  },

  // Sprite atlas levels of detail (font px in device pixels) and weights.
  // Tiny levels use heavier weights so the strokes survive downscaling.
  atlas: {
    lods: [2.5, 5, 10, 20, 44],
    weights: [700, 600, 600, 500, 500],
    width: 2048,
  },

  layout: {
    lineSpacing: 0.95, // min distance between neighbouring veins, × font size
    gap: 0.55, //         gap between phrases sitting end to end, × font size
    heartFraction: 0.032, // speckle hearts relative to phrase count
    fitTolerance: 0.025,
  },

  composition: {
    headY: 0.37, //        flower centre, fraction of viewport height
    headYPortrait: 0.355,
    scaleH: 0.36, //      petal length relative to viewport height
    scaleW: 0.45, //       … or width, whichever is smaller
    perspective: 7, //     focal distance in petal lengths
  },

  // ── Lily geometry (units: petal length ≈ 1) ───────────────────────────────
  lily: {
    openTilt: 31, // degrees the flower face tips up toward a viewer above
    budTilt: 66,
    roll: 4,
    throatRadius: 0.032,
    outer: {
      phi0: 90, length: 1.0, width: 0.165,
      th0: 50, thTip: -52, // midrib elevation at base / tip (recurve)
      wave: 0.05, waveFreq: 2.8, edgeRipple: 0.035,
    },
    inner: {
      phi0: 30, length: 0.94, width: 0.215,
      th0: 45, thTip: -44,
      wave: 0.085, waveFreq: 3.4, edgeRipple: 0.055,
    },
    stamen: {
      count: 6, length: 0.6, th0: 70, thTip: 12, width: 0.004,
      antherLength: 0.125, antherWidth: 0.024,
    },
    pistil: { length: 0.66, phi: 264, th0: 66, thTip: 30, width: 0.006, stigma: 0.03 },
    stem: { width: [0.034, 0.022], bottomX: 0.2 },
    leaves: [
      { attach: 0.24, psi: 16, length: 1.45, width: 0.082, th0: 50, drop: 112, twist: 1.1, fold: 0.38 },
      { attach: 0.38, psi: 158, length: 1.3, width: 0.078, th0: 56, drop: 118, twist: -1.0, fold: 0.36 },
      { attach: 0.56, psi: 34, length: 0.95, width: 0.07, th0: 62, drop: 120, twist: 0.8, fold: 0.34 },
    ],
  },

  // Relative font sizes per organ (petals also shrink toward edges and tips).
  sizes: {
    petalBase: 1.22, petalTip: 0.7, petalEdge: 0.28,
    leaf: 1.1, stem: 1.18, filament: 0.85, anther: 0.66, style: 0.74, heart: 0.85,
  },

  // ── Colour themes ─────────────────────────────────────────────────────────
  // Ramps are [t, hex] stops sampled into the fixed palette slots (palette.js).
  themes: {
    night: {
      dark: true,
      bg: '#0b0a12',
      petal: [[0, '#fff9f2'], [0.2, '#ffe0e8'], [0.45, '#ffa3c0'], [0.72, '#ff5f95'], [1, '#ff3d7a']],
      desat: { amount: 0.4, darken: 0.14 },
      stripe: [[0, '#eef6b4'], [0.55, '#d3e78c'], [1, '#f2cfae']],
      heart: [[0, '#c41f57'], [0.5, '#e2346d'], [1, '#9c1445']],
      anther: [[0, '#ffc45c'], [0.45, '#ff9a3c'], [1, '#e0622a']],
      filament: [[0, '#fbfde8'], [1, '#e9f5c4']],
      pistil: [[0, '#e8f0c2'], [0.5, '#c4da90'], [1, '#a3c26c']],
      green: [[0, '#dcefc6'], [0.45, '#a3e2b2'], [1, '#5fd39b']],
      overlay: ['#ff86b3', '#f7c4a0', '#ffd57e', '#ffffff'], // pink, rose-gold, gold, white
      bloom: 0.7,
      fillTint: 0.075,
      throat: ['rgba(236,248,170,0.42)', 'rgba(255,120,170,0.14)'],
      glowOp: 'lighter',
      alphaMul: 1,
      themeColor: '#0b0a12',
      sky: {
        stars: true,
        top: '#05040a', mid: '#0b0a12', low: '#161329',
        waterTop: '#0f0d1b', waterBottom: '#050409',
        horizon: 'rgba(205,195,255,0.22)',
        starColors: ['#eef2ff', '#f5f3ff', '#ffffff', '#fff0f5', '#ffe3ec', '#f6d4e2'],
        ripple: '#e9d9ff',
        moon: { text: '#efe9ff', disc: 'rgba(225,220,255,0.07)', halo: 'rgba(190,185,255,0.075)', textAlpha: 0.11 },
        constellation: 'rgba(255,214,206,0.6)', constellationGlow: 'rgba(255,140,180,0.7)',
        shooting: '#fff1f6',
        reflection: { alpha: 0.25, tint: [0.78, 0.84, 1.0] },
      },
    },
    morning: {
      dark: false,
      bg: '#f4ede2',
      petal: [[0, '#d7a1ac'], [0.28, '#b65d78'], [0.58, '#8f2b50'], [0.82, '#71183d'], [1, '#5a0e2e']],
      desat: { amount: 0.3, darken: -0.06 },
      stripe: [[0, '#6f8a2a'], [0.55, '#7f9238'], [1, '#9a5a48']],
      heart: [[0, '#4e0a26'], [0.5, '#6d0f33'], [1, '#3d081e']],
      anther: [[0, '#b5621a'], [0.45, '#9c4716'], [1, '#742e10']],
      filament: [[0, '#7c8a52'], [1, '#67784a']],
      pistil: [[0, '#6f8240'], [0.5, '#5d7334'], [1, '#4a5f28']],
      green: [[0, '#8aa384'], [0.45, '#55806a'], [1, '#1f5a3e']],
      overlay: ['#c0306c', '#b06c4c', '#a87622', '#3a0a1e'],
      bloom: 0,
      fillTint: 0.22,
      alphaMul: 1.3,
      throat: ['rgba(150,170,60,0.32)', 'rgba(170,60,100,0.10)'],
      glowOp: 'source-over',
      themeColor: '#f4ede2',
      sky: {
        stars: false,
        top: '#e3d9ef', mid: '#f1e7ea', low: '#fbe2d2',
        waterTop: '#efe3e4', waterBottom: '#ddd5e1',
        horizon: 'rgba(255,255,255,0.75)',
        starColors: ['#8a7aa0'],
        ripple: '#9b7f9a',
        moon: { text: '#e9905e', disc: 'rgba(255,236,214,0.55)', halo: 'rgba(255,214,178,0.32)', textAlpha: 0.12 },
        constellation: 'rgba(150,90,120,0.5)', constellationGlow: 'rgba(255,255,255,0)',
        shooting: '#a07090',
        reflection: { alpha: 0.17, tint: [1.0, 0.97, 1.02] },
      },
    },
  },

  // ── Motion ────────────────────────────────────────────────────────────────
  intro: {
    total: 4.6, //    seconds
    spread: 1.9, //   stem → petals stagger
    jitter: 0.35,
    durMin: 0.9, durMax: 1.5,
    openStart: 1.55, openDur: 2.6,
  },
  dissolve: { out: 0.95, outSpread: 0.6, hold: 2.0, in: 1.15, inSpread: 1.4 },
  idle: {
    sway: 0.0045, //      radians about the stem base
    breathe: 0.009, //    scale amplitude
    wobble: 1.3, //       head yaw/pitch degrees
    ripple: 1.0, //       petal ripple amplitude multiplier
    shimmer: 0.38, //     traveling highlight strength
    shimmerSpeed: 0.13, // cycles per second
    shimmerFreq: 1.1,
  },
  bud: { closeRate: 0.85, openRate: 1.3, closed: 0.0 },
  parallax: { yaw: 7, pitch: 5, smoothing: 3 },

  // ── Interaction ───────────────────────────────────────────────────────────
  pointer: {
    radius: 70, //   css px
    force: 1500, //  css px / s² at the centre
    glow: 0.85,
    spring: 95,
    damping: 10,
    glowDecay: 2.4,
  },
  pulse: { speed: 640, width: 46, life: 1.9, impulse: 2600, glow: 0.9 },
  zoom: { min: 1, maxCssFont: 28, wheel: 0.0018, smoothing: 7 },
  longPressMs: 460,
  doubleTapMs: 330,

  ambient: {
    pollenRate: 1.6, //     motes per second
    pollenMax: 70,
    fallEvery: [7, 13], //  seconds between falling-petal drifts
    fallCount: 42,
  },

  easter: { word: 'reen', duration: 4.4 },

  // ── Background (separate canvas behind the lily) ──────────────────────────
  background: {
    horizon: 0.79, //          fraction of viewport height (landscape)
    horizonPortrait: 0.8,
    stars: { desktop: 1000, mobile: 450, size: [1, 3], alpha: [0.15, 0.6], parallax: 9 },
    starLods: [3, 6, 12, 24, 48],
    constellation: { count: 12, idle: 20, rest: 1.0, draw: 3.6, hold: 4, fade: 1.8, cooldown: 25 },
    moon: { x: 0.16, y: 0.19, xPortrait: 0.2, yPortrait: 0.1, radius: 0.1, radiusPortrait: 0.13, parallax: 4 },
    reflection: { headAt: 0.62, amp: 3.2, freq: 0.1 },
    ripple: { speed: 105, life: 3.0, rings: 3, max: 4 },
    shooting: { every: [32, 48], first: [16, 24], speed: 900 },
    lightShift: 5, //          css px the bloom leans toward the moon
  },
};
