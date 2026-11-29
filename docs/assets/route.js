// Page and route transitions.
//
//   import { transition } from '@freelysta/motion/route';
//
//   await transition(() => navigate('/pricing'), { type: 'slide' });
//   await transition(() => navigate(-1),         { type: 'slide', direction: 'back' });
//
// Uses the browser's View Transitions API when it exists, so the old and new
// page animate as snapshots. Elsewhere it falls back to fading the page
// container out and back in. With reduced motion it simply runs your update.
// In React, make the update synchronous: transition(() => flushSync(() => navigate(to))),
// or use useRouteTransition() from '@freelysta/motion/react'.
//
// Give an element data-fm-name="hero" on both pages and it morphs between them.

import { prefersReducedMotion } from './motion.js';
import { hasDom, resolveDuration, resolveEasing } from './util.js';

export const ROUTE_TYPES = ['fade', 'slide', 'rise'];

/** true when the browser can run native view transitions. */
export function supportsViewTransitions() {
  return hasDom() && typeof document.startViewTransition === 'function';
}

/** Turn data-fm-name="x" into view-transition-name: x, so shared elements morph. */
export function nameElements(root = document) {
  if (!hasDom()) return;
  root.querySelectorAll('[data-fm-name]').forEach((el) => {
    el.style.viewTransitionName = el.getAttribute('data-fm-name');
  });
}

const offset = (type, dir, sign) => {
  const d = sign * (dir === 'back' ? -1 : 1);
  if (type === 'slide') return `translateX(${d * 28}px)`;
  if (type === 'rise') return `translateY(${sign > 0 ? 18 : 0}px)`;
  return 'none';
};

async function fallback(update, { type, direction, container, duration, easing }) {
  const el = container || document.querySelector('[data-fm-route-root]') || document.body;
  if (typeof el.animate !== 'function') { await update(); return 'none'; }
  const half = Math.max(80, Math.round(duration / 2));
  const out = el.animate(
    [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: offset(type, direction, -1) }],
    { duration: half, easing: resolveEasing('in'), fill: 'forwards' });
  await out.finished.catch(() => {});
  try { await update(); } catch (err) { out.cancel(); throw err; }
  const inn = el.animate(
    [{ opacity: 0, transform: offset(type, direction, 1) }, { opacity: 1, transform: 'none' }],
    { duration: half, easing, fill: 'both' });
  out.cancel();
  await inn.finished.catch(() => {});
  inn.cancel();
  return 'fallback';
}

/**
 * Run `update` (which swaps the page) inside a transition.
 * Options: type ('fade'|'slide'|'rise'), direction ('forward'|'back'),
 * native (use View Transitions when available, default true),
 * container (element to animate in the fallback; default [data-fm-route-root] or body),
 * duration, easing.
 * Resolves to 'view-transition', 'fallback' or 'none'.
 */
export async function transition(update, options = {}) {
  const { type = 'fade', direction = 'forward', native = true, container, duration, easing } = options;
  if (!hasDom() || prefersReducedMotion()) { await update(); return 'none'; }

  const dur = resolveDuration(duration ?? 'base');
  const ease = resolveEasing(easing ?? 'out');

  if (native && supportsViewTransitions()) {
    const html = document.documentElement;
    html.setAttribute('data-fm-route', type);
    html.setAttribute('data-fm-route-dir', direction);
    if (duration != null) html.style.setProperty('--fm-route-dur', `${dur}ms`);
    if (easing != null) html.style.setProperty('--fm-route-ease', ease);
    nameElements();
    try {
      const vt = document.startViewTransition(async () => { await update(); nameElements(); });
      await vt.updateCallbackDone;
      await vt.finished.catch(() => {});
    } finally {
      html.removeAttribute('data-fm-route');
      html.removeAttribute('data-fm-route-dir');
      html.style.removeProperty('--fm-route-dur');
      html.style.removeProperty('--fm-route-ease');
    }
    return 'view-transition';
  }
  return fallback(update, { type, direction, container, duration: dur, easing: ease });
}
