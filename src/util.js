// Small helpers shared by the optional modules. Not part of the public API.
import { duration as DURATIONS, easing as EASINGS } from './tokens.js';

export const hasDom = () => typeof document !== 'undefined' && typeof window !== 'undefined';
export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/** 'reveal' -> 700, 350 -> 350, '240ms' -> 240. Unknown values fall back. */
export function resolveDuration(value = 'reveal', fallback = DURATIONS.reveal) {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, value);
  if (typeof value === 'string') {
    if (value in DURATIONS) return DURATIONS[value];
    const n = parseFloat(value);
    if (Number.isFinite(n)) return Math.max(0, /\bs$/.test(value) && !/ms$/.test(value) ? n * 1000 : n);
  }
  return fallback;
}

/** 'out' -> the token's cubic-bezier. Any other string is passed through (e.g. 'linear'). */
export function resolveEasing(value = 'out') {
  if (typeof value === 'string' && value in EASINGS) return EASINGS[value];
  return typeof value === 'string' && value ? value : EASINGS.out;
}

export const raf = (cb) =>
  typeof globalThis.requestAnimationFrame === 'function'
    ? globalThis.requestAnimationFrame(cb)
    : setTimeout(() => cb(Date.now()), 16);
export const caf = (id) =>
  typeof globalThis.cancelAnimationFrame === 'function' ? globalThis.cancelAnimationFrame(id) : clearTimeout(id);
