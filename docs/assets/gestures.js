// Gestures on Pointer Events: swipe, tap, double tap, long press, drag and pinch.
// Dependency free. Every function returns an `off()` that removes its listeners.
//
//   import { swipe, drag, longPress } from '@freelysta/motion/gestures';
//   const off = swipe(el, ({ direction }) => go(direction));
//   drag(card, { axis: 'x', snapBack: true });
//
//   <div data-fm-drag="x" data-fm-snap>…</div>   // declarative drag, via gestures()
//
// Gestures are direct manipulation, so they keep working with reduced motion;
// only the spring-back after a drag becomes instant.

import { prefersReducedMotion } from './motion.js';
import { hasDom, resolveDuration } from './util.js';

const on = (el, type, fn, opts) => { el.addEventListener(type, fn, opts); return () => el.removeEventListener(type, fn, opts); };
const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
const primary = (e) => !(e.pointerType === 'mouse' && e.button > 0);

function touchAction(el, value) {
  const prev = el.style.touchAction;
  el.style.touchAction = value;
  return () => { el.style.touchAction = prev; };
}
const combine = (offs) => () => offs.splice(0).forEach((f) => f());

/** Fires once per quick, long-enough drag. { direction: 'left'|'right'|'up'|'down', dx, dy, distance, velocity (px/ms) }. */
export function swipe(el, handler, { threshold = 48, maxTime = 700, axis = 'both' } = {}) {
  let s = null;
  const offs = [touchAction(el, axis === 'x' ? 'pan-y' : axis === 'y' ? 'pan-x' : 'none')];
  offs.push(on(el, 'pointerdown', (e) => { if (primary(e)) s = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp }; }));
  offs.push(on(el, 'pointerup', (e) => {
    if (!s || e.pointerId !== s.id) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y, dt = e.timeStamp - s.t;
    const ax = Math.abs(dx), ay = Math.abs(dy);
    const horizontal = ax >= ay;
    s = null;
    if (axis === 'x' && !horizontal) return;
    if (axis === 'y' && horizontal) return;
    const distance = horizontal ? ax : ay;
    if (distance < threshold || dt > maxTime) return;
    handler({
      direction: horizontal ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'),
      dx, dy, distance, velocity: distance / Math.max(dt, 1), event: e,
    });
  }));
  offs.push(on(el, 'pointercancel', () => { s = null; }));
  return combine(offs);
}

function tapCore(el, onTap, { slop = 10, maxTime = 300 } = {}) {
  let s = null;
  const offs = [];
  offs.push(on(el, 'pointerdown', (e) => { if (primary(e)) s = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp }; }));
  offs.push(on(el, 'pointermove', (e) => { if (s && e.pointerId === s.id && dist(s.x, s.y, e.clientX, e.clientY) > slop) s = null; }));
  offs.push(on(el, 'pointerup', (e) => {
    if (!s || e.pointerId !== s.id) return;
    const ok = dist(s.x, s.y, e.clientX, e.clientY) <= slop && e.timeStamp - s.t <= maxTime;
    s = null;
    if (ok) onTap(e);
  }));
  offs.push(on(el, 'pointercancel', () => { s = null; }));
  return combine(offs);
}

/** A quick press and release without moving. { x, y, event }. */
export function tap(el, handler, options) {
  return tapCore(el, (e) => handler({ x: e.clientX, y: e.clientY, event: e }), options);
}

/** Two taps close together in time and place. `delay` is the gap in ms. */
export function doubleTap(el, handler, { delay = 300, radius = 40, ...options } = {}) {
  let prev = null;
  return tapCore(el, (e) => {
    if (prev && e.timeStamp - prev.t <= delay && dist(prev.x, prev.y, e.clientX, e.clientY) <= radius) {
      prev = null;
      handler({ x: e.clientX, y: e.clientY, event: e });
    } else prev = { t: e.timeStamp, x: e.clientX, y: e.clientY };
  }, options);
}

/** Fires after the pointer has been held still for `delay` ms. */
export function longPress(el, handler, { delay = 500, slop = 10 } = {}) {
  let s = null, timer = null;
  const clear = () => { if (timer != null) clearTimeout(timer); timer = null; s = null; };
  const offs = [];
  offs.push(on(el, 'pointerdown', (e) => {
    if (!primary(e)) return;
    clear();
    s = { id: e.pointerId, x: e.clientX, y: e.clientY };
    timer = setTimeout(() => { const at = s; clear(); if (at) handler({ x: at.x, y: at.y, event: e }); }, delay);
  }));
  offs.push(on(el, 'pointermove', (e) => { if (s && e.pointerId === s.id && dist(s.x, s.y, e.clientX, e.clientY) > slop) clear(); }));
  offs.push(on(el, 'pointerup', clear));
  offs.push(on(el, 'pointercancel', clear));
  offs.push(() => clear());
  return combine(offs);
}

/**
 * Make an element draggable by moving its transform. Put it on a wrapper that
 * has no other transform.
 * Options: axis ('x'|'y'|'both'), bounds { left, right, top, bottom } as offsets,
 * snapBack (spring home on release), onStart, onMove, onEnd.
 * Returns off(); off.reset() puts it back at the start.
 */
export function drag(el, options = {}) {
  const { axis = 'both', bounds, snapBack = false, onStart, onMove, onEnd } = options;
  let x = 0, y = 0, a = null, cleanup = null;
  const offs = [touchAction(el, 'none')];

  const place = () => {
    el.style.transform = x || y ? `translate3d(${x}px, ${y}px, 0)` : '';
  };
  const limit = (v, lo, hi) => Math.min(hi ?? Infinity, Math.max(lo ?? -Infinity, v));

  offs.push(on(el, 'pointerdown', (e) => {
    if (a || !primary(e)) return;
    clearTimeout(cleanup);
    a = { id: e.pointerId, sx: e.clientX, sy: e.clientY, bx: x, by: y, lt: e.timeStamp, vx: 0, vy: 0 };
    el.style.transition = 'none';
    el.setAttribute('data-fm-dragging', '');
    el.setPointerCapture?.(e.pointerId);
    onStart?.({ x, y, event: e });
  }));
  offs.push(on(el, 'pointermove', (e) => {
    if (!a || e.pointerId !== a.id) return;
    const nx = axis === 'y' ? a.bx : limit(a.bx + e.clientX - a.sx, bounds?.left, bounds?.right);
    const ny = axis === 'x' ? a.by : limit(a.by + e.clientY - a.sy, bounds?.top, bounds?.bottom);
    const dt = Math.max(e.timeStamp - a.lt, 1);
    a.vx = (nx - x) / dt; a.vy = (ny - y) / dt; a.lt = e.timeStamp;
    x = nx; y = ny; place();
    onMove?.({ x, y, dx: x - a.bx, dy: y - a.by, event: e });
  }));
  const end = (e) => {
    if (!a || e.pointerId !== a.id) return;
    const done = { x, y, velocityX: a.vx, velocityY: a.vy, snapped: snapBack, event: e };
    a = null;
    el.removeAttribute('data-fm-dragging');
    el.releasePointerCapture?.(e.pointerId);
    if (snapBack) {
      x = 0; y = 0;
      if (prefersReducedMotion()) el.style.transition = 'none';
      else {
        el.style.transition = 'transform var(--fm-dur-slow, 900ms) var(--fm-ease-bounce, cubic-bezier(0.34, 1.56, 0.64, 1))';
        cleanup = setTimeout(() => { el.style.transition = ''; }, resolveDuration('slow') + 60);
      }
      place();
    }
    onEnd?.(done);
  };
  offs.push(on(el, 'pointerup', end));
  offs.push(on(el, 'pointercancel', end));

  const off = combine(offs);
  const wrapped = () => { clearTimeout(cleanup); off(); };
  wrapped.reset = () => { x = 0; y = 0; el.style.transition = ''; place(); };
  return wrapped;
}

/**
 * Two-finger pinch, and trackpad pinch (ctrl + wheel) on desktop.
 * handler({ scale, delta, center: { x, y }, source: 'touch'|'wheel' }) with scale
 * relative to the start of the gesture (1 = unchanged). onEnd({ scale }) when it ends.
 */
export function pinch(el, handler, { onEnd, wheel = true } = {}) {
  const pts = new Map();
  let startDist = 0, scale = 1, active = false;
  const offs = [touchAction(el, 'none')];
  const centerOf = () => { const [p, q] = [...pts.values()]; return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }; };
  const spread = () => { const [p, q] = [...pts.values()]; return dist(p.x, p.y, q.x, q.y); };

  offs.push(on(el, 'pointerdown', (e) => {
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { startDist = spread() || 1; scale = 1; active = true; }
  }));
  offs.push(on(el, 'pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size !== 2 || !active) return;
    const next = spread() / startDist;
    const delta = next - scale;
    scale = next;
    handler({ scale, delta, center: centerOf(), source: 'touch', event: e });
  }));
  const up = (e) => {
    pts.delete(e.pointerId);
    if (active && pts.size < 2) { active = false; onEnd?.({ scale }); }
  };
  offs.push(on(el, 'pointerup', up));
  offs.push(on(el, 'pointercancel', up));

  if (wheel) {
    let ws = 1, idle = null;
    offs.push(on(el, 'wheel', (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const next = ws * Math.exp(-e.deltaY * 0.01);
      const delta = next - ws;
      ws = next;
      handler({ scale: ws, delta, center: { x: e.clientX, y: e.clientY }, source: 'wheel', event: e });
      clearTimeout(idle);
      idle = setTimeout(() => { const s = ws; ws = 1; onEnd?.({ scale: s }); }, 250);
    }, { passive: false }));
    offs.push(() => clearTimeout(idle));
  }
  return combine(offs);
}

/**
 * Wire up [data-fm-drag] elements. data-fm-drag="x|y|both", data-fm-snap to spring home.
 * Returns { refresh, destroy }.
 */
export function gestures(options = {}) {
  const noop = { refresh() {}, destroy() {} };
  if (!hasDom()) return noop;
  const { root = document, watch = true } = options;
  const wired = new Map();
  let mo = null;

  const wire = (el) => {
    if (wired.has(el)) return;
    const v = el.getAttribute('data-fm-drag');
    const snap = el.getAttribute('data-fm-snap');
    wired.set(el, drag(el, {
      axis: v === 'x' || v === 'y' ? v : 'both',
      snapBack: snap !== null && snap !== 'false',
    }));
  };
  const scan = (scope) => {
    if (scope.matches && scope.matches('[data-fm-drag]')) wire(scope);
    scope.querySelectorAll('[data-fm-drag]').forEach(wire);
  };
  scan(root);
  if (watch && typeof MutationObserver === 'function') {
    mo = new MutationObserver((records) => {
      for (const rec of records) rec.addedNodes.forEach((n) => { if (n.nodeType === 1) scan(n); });
    });
    mo.observe(root === document ? document.body : root, { childList: true, subtree: true });
  }
  return {
    refresh() { scan(root); },
    destroy() { mo?.disconnect(); wired.forEach((off) => off()); wired.clear(); },
  };
}
