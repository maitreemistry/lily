/**
 * Unified pointer / keyboard input → semantic callbacks:
 *   move(x, y, type)  leave()  tap(x, y)  doubleTap(x, y)
 *   holdStart() holdEnd()  zoom(factor, x, y)  pinch(scale, x, y, start)
 *   pan(dx, dy)  key(ch)  escape()  gesture()  (first user gesture)
 * Coordinates are css px relative to the canvas.
 */
export function initGestures(el, h, cfg, canZoomPan) {
  const pts = new Map();
  let press = null; // single-pointer press info
  let pinch = null;
  let lastTap = { t: 0, x: 0, y: 0 };
  let holding = false;
  let gestured = false;

  const pos = (e) => {
    const r = el.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const firstGesture = () => {
    if (!gestured) {
      gestured = true;
      h.gesture?.();
    }
  };
  const endHold = () => {
    if (holding) {
      holding = false;
      h.holdEnd();
    }
  };
  const pinchInfo = () => {
    const [a, b] = [...pts.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };

  el.addEventListener('pointerdown', (e) => {
    firstGesture();
    const [x, y] = pos(e);
    try {
      el.setPointerCapture(e.pointerId);
    } catch {}
    pts.set(e.pointerId, { x, y });
    if (pts.size === 1) {
      press = { id: e.pointerId, x, y, lx: x, ly: y, t: performance.now(), moved: false, type: e.pointerType };
      press.timer = setTimeout(() => {
        if (press && !press.moved && pts.size === 1) {
          holding = true;
          h.holdStart();
        }
      }, cfg.longPressMs);
      h.move(x, y, e.pointerType, true);
    } else if (pts.size === 2) {
      if (press) clearTimeout(press.timer);
      press = null;
      endHold();
      const p = pinchInfo();
      pinch = { d0: p.d, x: p.x, y: p.y };
      h.pinch(1, p.x, p.y, true);
    }
  });

  el.addEventListener('pointermove', (e) => {
    const [x, y] = pos(e);
    if (pts.has(e.pointerId)) pts.set(e.pointerId, { x, y });
    if (pinch && pts.size >= 2) {
      const p = pinchInfo();
      h.pinch(p.d / pinch.d0, p.x, p.y, false);
      h.pan(p.x - pinch.x, p.y - pinch.y);
      pinch.x = p.x;
      pinch.y = p.y;
      return;
    }
    if (press && press.id === e.pointerId) {
      if (!press.moved && Math.hypot(x - press.x, y - press.y) > 8) {
        press.moved = true;
        clearTimeout(press.timer);
      }
      if (press.moved && canZoomPan()) h.pan(x - press.lx, y - press.ly);
      press.lx = x;
      press.ly = y;
    }
    if (e.pointerType === 'mouse' || pts.has(e.pointerId)) h.move(x, y, e.pointerType, pts.has(e.pointerId));
  });

  const up = (e, cancelled) => {
    const [x, y] = pos(e);
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    if (press && press.id === e.pointerId) {
      clearTimeout(press.timer);
      const wasHold = holding;
      endHold();
      const dur = performance.now() - press.t;
      if (!cancelled && !wasHold && !press.moved && dur < 420) {
        const now = performance.now();
        if (now - lastTap.t < cfg.doubleTapMs && Math.hypot(x - lastTap.x, y - lastTap.y) < 40) {
          lastTap.t = 0;
          h.doubleTap(x, y);
        } else {
          lastTap = { t: now, x, y };
          h.tap(x, y);
        }
      }
      press = null;
    }
    if (e.pointerType !== 'mouse') h.leave();
  };
  el.addEventListener('pointerup', (e) => up(e, false));
  el.addEventListener('pointercancel', (e) => up(e, true));
  el.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse') h.leave();
  });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const [x, y] = pos(e);
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      h.zoom(Math.exp(-dy * cfg.zoom.wheel * (e.ctrlKey ? 2.5 : 1)), x, y);
    },
    { passive: false },
  );
  // Safari trackpad pinch
  el.addEventListener('gesturestart', (e) => e.preventDefault());

  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.key === 'Enter')) return;
    if (e.code === 'Space') {
      e.preventDefault();
      firstGesture();
      if (!e.repeat && !holding) {
        holding = true;
        h.holdStart();
      }
      return;
    }
    if (e.key === 'Escape') return h.escape();
    if (e.key === '+' || e.key === '=') return h.zoom(1.35, el.clientWidth / 2, el.clientHeight / 2);
    if (e.key === '-' || e.key === '_') return h.zoom(1 / 1.35, el.clientWidth / 2, el.clientHeight / 2);
    if (!e.metaKey && !e.ctrlKey && !e.altKey) h.key(e.key);
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') endHold();
  });
  window.addEventListener('blur', endHold);
}
