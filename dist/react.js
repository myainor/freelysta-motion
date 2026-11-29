// Thin React layer over @freelysta/motion. No JSX, so it ships without a build.
//
//   import { MotionRoot, Reveal, Stagger } from '@freelysta/motion/react';
//   import '@freelysta/motion/css';
//
//   <MotionRoot>            // once, near the top of the app
//     <Reveal as="h2">…</Reveal>
//     <Stagger>…children reveal one after another…</Stagger>
//   </MotionRoot>

import { createElement, Fragment, useEffect, useSyncExternalStore } from 'react';
import { init, prefersReducedMotion } from './index.js';

/** Starts the motion system for the whole app. Renders its children untouched. */
export function MotionRoot({ children, threshold, rootMargin }) {
  useEffect(() => {
    const motion = init({ threshold, rootMargin });
    return () => motion.destroy();
  }, [threshold, rootMargin]);
  return createElement(Fragment, null, children);
}

/** Reveal an element as it scrolls into view. */
export function Reveal({ as = 'div', variant = 'up', delay, children, ...rest }) {
  const props = { ...rest, 'data-fm': variant };
  if (delay != null) props['data-fm-delay'] = String(delay);
  return createElement(as, props, children);
}

/** Reveal direct children one after another. `step` is milliseconds between them. */
export function Stagger({ as = 'div', step, children, ...rest }) {
  const props = { ...rest, 'data-fm-stagger': step != null ? String(step) : '' };
  return createElement(as, props, children);
}

/** Idle mascot motion. Wrap the mascot (not an element that also uses <Reveal>). */
export function Bob({ as = 'div', className = '', children, ...rest }) {
  return createElement(as, { ...rest, className: `fm-bob ${className}`.trim() }, children);
}

const subscribe = (cb) => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};

/** true when the visitor prefers reduced motion. Safe to call during SSR (returns false). */
export function useReducedMotion() {
  return useSyncExternalStore(subscribe, prefersReducedMotion, () => false);
}
