// Thin React layer over @freelysta/motion. No JSX, so it ships without a build.
//
//   import { MotionRoot, Reveal, Stagger } from '@freelysta/motion/react';
//   import '@freelysta/motion/css';
//
//   <MotionRoot>            // once, near the top of the app
//     <Reveal as="h2">…</Reveal>
//     <Stagger>…children reveal one after another…</Stagger>
//   </MotionRoot>

import { createElement, Fragment, useEffect, useRef, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { init, prefersReducedMotion } from './index.js';
import { parallax as startParallax } from './parallax.js';
import { gestures as startGestures, swipe, tap, doubleTap, longPress, pinch, drag } from './gestures.js';
import { transition } from './route.js';

const GESTURES = { swipe, tap, doubleTap, longPress, pinch };

/**
 * Starts the motion system for the whole app: scroll reveal, plus parallax and
 * declarative drag unless you turn them off. Renders its children untouched.
 */
export function MotionRoot({ children, threshold, rootMargin, parallax = true, gestures = true }) {
  useEffect(() => {
    const motion = init({ threshold, rootMargin });
    const par = parallax ? startParallax() : null;
    const ges = gestures ? startGestures() : null;
    return () => { motion.destroy(); par?.destroy(); ges?.destroy(); };
  }, [threshold, rootMargin, parallax, gestures]);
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

/** Parallax wrapper. speed: 0.2 is gentle, negative moves faster than the page. */
export function Parallax({ as = 'div', speed = 0.2, axis = 'y', children, ...rest }) {
  const props = { ...rest, 'data-fm-parallax': String(speed) };
  if (axis === 'x') props['data-fm-parallax-axis'] = 'x';
  return createElement(as, props, children);
}

/** Draggable wrapper, wired up by MotionRoot. snapBack springs it home on release. */
export function Draggable({ as = 'div', axis = 'both', snapBack = false, children, ...rest }) {
  const props = { ...rest, 'data-fm-drag': axis };
  if (snapBack) props['data-fm-snap'] = '';
  return createElement(as, props, children);
}

/**
 * Build a timeline once the elements exist. Returns a ref; the timeline is at ref.current.
 *   const tl = useTimeline(() => timeline().add('.title', {...}), []);
 *   <button onClick={() => tl.current?.play()}>
 */
export function useTimeline(factory, deps = []) {
  const ref = useRef(null);
  useEffect(() => {
    const tl = factory();
    ref.current = tl;
    return () => { tl?.destroy?.(); ref.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}

/** Attach swipe, tap, doubleTap, longPress or pinch to a ref'd element. */
export function useGesture(ref, kind, handler, options) {
  const latest = useRef(handler);
  latest.current = handler;
  const key = JSON.stringify(options ?? {});
  useEffect(() => {
    const el = ref.current;
    const fn = GESTURES[kind];
    if (!el || !fn) return undefined;
    return fn(el, (info) => latest.current(info), options);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref, kind, key]);
}

/** Make a ref'd element draggable. See drag() for options. */
export function useDrag(ref, options) {
  const latest = useRef(options);
  latest.current = options;
  const key = `${options?.axis}|${options?.snapBack}|${JSON.stringify(options?.bounds ?? {})}`;
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const call = (name) => (state) => latest.current?.[name]?.(state);
    return drag(el, { ...latest.current, onStart: call('onStart'), onMove: call('onMove'), onEnd: call('onEnd') });
  }, [ref, key]);
}

/**
 * Returns go(update, options) that runs a state or router update inside a route
 * transition. The update is flushed synchronously, as View Transitions need.
 *   const go = useRouteTransition();
 *   go(() => navigate('/pricing'), { type: 'slide' });
 */
export function useRouteTransition() {
  return (update, options) => transition(() => flushSync(update), options);
}
