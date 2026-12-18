/**
 * Low mist: three CSS layers of horizontally tileable fBm fog drifting on the
 * compositor (transform-only animation), so they cost no per-frame JS. The
 * container follows the camera with a single transform.
 */
const TILE = 1024;

function fogTexture(seed, cells, rows) {
  const W = TILE, H = 200;
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const octaves = [cells, cells * 2, cells * 4];
  const lat = octaves.map((n) => Array.from({ length: (n + 1) * (rows + 1) }, rnd));
  const val = (o, x, y) => {
    const n = octaves[o];
    const gx = (x / W) * n, gy = (y / H) * rows;
    const ix = Math.floor(gx), iy = Math.floor(gy);
    const fx = gx - ix, fy = gy - iy;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const L = lat[o];
    const at = (i, j) => L[(j % (rows + 1)) * (n + 1) + (i % n)]; // wraps in x
    const a = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * sx;
    const b = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * sx;
    return a + (b - a) * sy;
  };
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d');
  const img = x.createImageData(W, H);
  for (let py = 0; py < H; py++) {
    const env = Math.sin((py / H) * Math.PI);
    for (let px = 0; px < W; px++) {
      const v = val(0, px, py) * 0.55 + val(1, px, py) * 0.3 + val(2, px, py) * 0.15;
      const a = Math.max(0, (v - 0.38) / 0.62);
      const i = (py * W + px) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = a * a * env * 255;
    }
  }
  x.putImageData(img, 0, 0);
  return c.toDataURL();
}

export function initMist(el) {
  const layers = [
    [11, 6, 2],
    [23, 4, 2],
    [37, 9, 3],
  ];
  el.innerHTML = '';
  layers.forEach(([seed, cells, rows], i) => {
    const d = document.createElement('i');
    d.className = `mist-l mist-l${i}`;
    d.style.backgroundImage = `url(${fogTexture(seed * 9973, cells, rows)})`;
    el.appendChild(d);
  });
}

export function placeMist(el, hz, cam) {
  el.style.setProperty('--hz', `${hz}px`);
  const tr = `translate(${cam.offX}px, ${cam.offY}px) scale(${cam.zoom})`;
  if (el._tr !== tr) {
    el._tr = tr;
    el.style.transform = tr;
  }
}
