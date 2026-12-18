/** Bloom pulse: a ring expanding from a click, pushing and lighting the text. */
export function addPulse(state, xDev, yDev) {
  state.pulses.push({ x: xDev, y: yDev, age: 0 });
  if (state.pulses.length > 5) state.pulses.shift();
}

export function updatePulses(state, cfg, dt) {
  const life = cfg.pulse.life;
  for (const p of state.pulses) p.age += dt;
  if (state.pulses.length && state.pulses[0].age > life) state.pulses = state.pulses.filter((p) => p.age <= life);
}
