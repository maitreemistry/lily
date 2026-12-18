import { DEG } from '../geometry/math.js';

/**
 * Idle life: the whole flower breathes (scale) and sways about the stem base
 * on slow, incommensurate sines; the head wobbles a touch; petals ripple
 * (inside Petal.build, scaled by pose.ripple); parallax tilt comes from input.
 */
export function computePose(state, cfg, pose) {
  const t = state.t;
  const C = cfg.idle;
  const m = state.static ? 0 : state.reduced ? 0.5 : 1;
  pose.t = t;
  pose.open = state.open;
  pose.motion = state.static ? 0 : state.reduced ? 0.3 : 1;
  pose.ripple = state.static || state.reduced ? 0 : C.ripple;
  pose.swayAngle = (Math.sin(t * 0.37) * 0.65 + Math.sin(t * 0.23 + 1.3) * 0.35) * C.sway * m;
  pose.breathe = 1 + Math.sin(t * 0.52) * C.breathe * m;
  pose.headYaw = Math.sin(t * 0.19 + 0.7) * C.wobble * DEG * m;
  pose.headPitch = Math.sin(t * 0.27) * C.wobble * 0.7 * DEG * m;
  pose.viewYaw = state.tilt.x * cfg.parallax.yaw * DEG;
  pose.viewPitch = state.tilt.y * cfg.parallax.pitch * DEG;
  return pose;
}

export function shimmerAmount(state, cfg) {
  return state.static || state.reduced ? 0 : cfg.idle.shimmer;
}
