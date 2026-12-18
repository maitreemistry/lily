import { clamp } from '../geometry/math.js';

/**
 * Camera: screen = base·zoom + off (css px). Zoom eases toward its target while
 * keeping the anchor point (cursor / pinch centre) fixed; offsets are clamped
 * so the artwork always covers the viewport, which returns off → 0 at zoom 1.
 */
export function zoomAt(cam, factor, x, y) {
  cam.zoomTarget = clamp(cam.zoomTarget * factor, 1, cam.maxZoom);
  cam.ax = x;
  cam.ay = y;
}

export function setZoom(cam, z, x, y) {
  cam.zoomTarget = clamp(z, 1, cam.maxZoom);
  cam.ax = x;
  cam.ay = y;
}

export function panBy(cam, dx, dy, W, H) {
  cam.offX += dx;
  cam.offY += dy;
  clampCam(cam, W, H);
}

export function resetZoom(cam, W, H) {
  cam.zoomTarget = 1;
  cam.ax = W / 2;
  cam.ay = H / 2;
}

function clampCam(cam, W, H) {
  cam.offX = clamp(cam.offX, W * (1 - cam.zoom), 0);
  cam.offY = clamp(cam.offY, H * (1 - cam.zoom), 0);
}

export function updateCamera(cam, dt, W, H, smoothing) {
  const z0 = cam.zoom;
  let z1 = z0 + (cam.zoomTarget - z0) * (1 - Math.exp(-dt * smoothing));
  if (Math.abs(z1 - cam.zoomTarget) < 0.0005) z1 = cam.zoomTarget;
  if (z1 !== z0) {
    cam.offX = cam.ax - (cam.ax - cam.offX) * (z1 / z0);
    cam.offY = cam.ay - (cam.ay - cam.offY) * (z1 / z0);
    cam.zoom = z1;
  }
  clampCam(cam, W, H);
}
