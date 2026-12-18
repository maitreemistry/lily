/** Point-in-polygon against each hoverable organ's projected outline, front first. */
function inside(ol, x, y) {
  let c = false;
  const n = ol.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const yi = ol[i + 1], yj = ol[j + 1];
    if (yi > y !== yj > y && x < ((ol[j] - ol[i]) * (y - yi)) / (yj - yi) + ol[i]) c = !c;
  }
  return c;
}

export function pickOrgan(sorted, x, y) {
  for (let i = sorted.length - 1; i >= 0; i--) {
    const o = sorted[i];
    if (o.hoverable && o.alpha > 0.5 && inside(o.outline, x, y)) return o.index;
  }
  return -1;
}

/** Smooth hover lift and fire a brief glow when a petal is entered. */
export function updateHover(organs, hovered, prev, dt) {
  const k = 1 - Math.exp(-dt * 6);
  const g = Math.exp(-dt * 1.8);
  for (const o of organs) {
    if (!o.hoverable) continue;
    const target = o.index === hovered ? 1 : 0;
    o.hover += (target - o.hover) * k;
    o.glowPulse *= g;
    if (o.index === hovered && hovered !== prev) o.glowPulse = 1;
  }
}
