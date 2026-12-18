/**
 * A soft additive glow in the flower's throat: yellow-green at the heart,
 * fading through rose. Drawn after the petals and before the stamens so the
 * flower seems lit from within.
 */
export function throatCenter(flower) {
  let x = 0, y = 0;
  for (const p of flower.petals) {
    const k = (p.V - 1) >> 1;
    x += p.px[k];
    y += p.py[k];
  }
  const n = flower.petals.length;
  return { x: x / n, y: y / n };
}

export function drawThroat(ctx, c, radius, theme, alpha) {
  if (alpha < 0.01) return;
  const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, radius);
  g.addColorStop(0, theme.throat[0]);
  g.addColorStop(0.45, theme.throat[1]);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = theme.dark ? 'lighter' : 'multiply';
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.fillRect(c.x - radius, c.y - radius, radius * 2, radius * 2);
}
