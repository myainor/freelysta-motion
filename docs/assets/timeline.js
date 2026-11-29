// Timelines: sequence and overlap animations, then play, pause, reverse or scrub them.
//
//   import { timeline } from '@freelysta/motion/timeline';
//
//   const tl = timeline()
//     .add('.title',  { from: { y: 24, opacity: 0 }, to: { y: 0, opacity: 1 } })
//     .add('.lede',   { from: { y: 18, opacity: 0 }, to: { y: 0, opacity: 1 } }, '<+120')
//     .add('.card',   { from: { scale: 0.9, opacity: 0 }, to: { scale: 1, opacity: 1 }, stagger: 70 }, '-=200');
//   await tl.play();
//
// Built on the Web Animations API, driven by one clock so it can be paused,
// reversed and scrubbed. With reduced motion, play() jumps straight to the end.

import { prefersReducedMotion } from './motion.js';
import { hasDom, clamp, resolveDuration, resolveEasing, raf, caf } from './util.js';

const IDENTITY = { x: 0, y: 0, scale: 1, rotate: 0 };
const px = (v) => (typeof v === 'number' ? `${v}px` : v);

function toKeyframe(spec, keys) {
  const { x, y, scale, rotate, ...rest } = spec;
  const out = {};
  const t = [];
  const val = (k, v) => (v !== undefined ? v : keys?.has(k) ? IDENTITY[k] : undefined);
  const vx = val('x', x), vy = val('y', y), vr = val('rotate', rotate), vs = val('scale', scale);
  if (vx !== undefined || vy !== undefined) t.push(`translate(${px(vx ?? 0)}, ${px(vy ?? 0)})`);
  if (vr !== undefined) t.push(`rotate(${typeof vr === 'number' ? `${vr}deg` : vr})`);
  if (vs !== undefined) t.push(`scale(${vs})`);
  if (t.length) out.transform = t.join(' ');
  return Object.assign(out, rest);
}

function frames(from, to) {
  if (!from && !to) return null;
  const used = new Set();
  for (const s of [from, to]) for (const k of ['x', 'y', 'scale', 'rotate']) if (s && s[k] !== undefined) used.add(k);
  // when both ends are given, give both the same transform functions so they interpolate cleanly
  if (from && to) return [toKeyframe(from, used), toKeyframe(to, used)];
  if (from) return [toKeyframe(from), {}];
  return [toKeyframe(to)];
}

function resolveTargets(target) {
  if (!target) return [];
  if (typeof target === 'string') return hasDom() ? Array.from(document.querySelectorAll(target)) : [];
  if (typeof target.length === 'number' && typeof target.animate !== 'function') return Array.from(target);
  return [target];
}

/** Start time for a step. `undefined` = after the previous step. */
function startFor(position, prevStart, prevEnd) {
  let t;
  if (position === undefined) t = prevEnd;
  else if (typeof position === 'number') t = position;
  else {
    const s = String(position).trim();
    let m;
    if ((m = /^<\s*([+-]\s*\d+(?:\.\d+)?)?$/.exec(s))) t = prevStart + (m[1] ? Number(m[1].replace(/\s/g, '')) : 0);
    else if ((m = /^([+-])=\s*(\d+(?:\.\d+)?)$/.exec(s))) t = prevEnd + (m[1] === '+' ? 1 : -1) * Number(m[2]);
    else t = Number.isFinite(Number(s)) ? Number(s) : prevEnd;
  }
  return Math.max(0, t);
}

/**
 * Create a timeline.
 * Options: defaults ({ duration, easing }), speed (1), onUpdate(progress), onComplete().
 */
export function timeline(options = {}) {
  const defaults = { duration: 'reveal', easing: 'out', ...options.defaults };
  const speed = Number(options.speed) > 0 ? Number(options.speed) : 1;
  const entries = [];
  let total = 0, time = 0, dir = 1, rafId = null, last = null, playing = false;
  let prevStart = 0, prevEnd = 0;
  let waiters = [];

  const apply = (t) => {
    for (const e of entries) e.anim.currentTime = clamp(t - e.start, 0, e.dur);
    options.onUpdate?.(total ? t / total : 0);
  };
  const settle = () => { const w = waiters; waiters = []; w.forEach((r) => r()); };
  const stop = () => { if (rafId != null) caf(rafId); rafId = null; playing = false; last = null; };

  const tick = (ts) => {
    rafId = null;
    if (last == null) last = ts;
    else { time += (ts - last) * dir * speed; last = ts; }
    time = clamp(time, 0, total);
    apply(time);
    if ((dir > 0 && time >= total) || (dir < 0 && time <= 0)) {
      stop();
      options.onComplete?.();
      settle();
      return;
    }
    rafId = raf(tick);
  };

  const run = (direction) => {
    dir = direction;
    if (!total || prefersReducedMotion()) {
      stop(); time = direction > 0 ? total : 0; apply(time); options.onComplete?.();
      return Promise.resolve();
    }
    if (dir > 0 && time >= total) time = 0;
    if (dir < 0 && time <= 0) time = total;
    apply(time);
    playing = true;
    if (rafId == null) { last = null; rafId = raf(tick); }
    return new Promise((res) => waiters.push(res));
  };

  const tl = {
    /** Add a step. target: element, list, or selector. See header for positions. */
    add(target, spec = {}, position) {
      const els = resolveTargets(target);
      const dur = resolveDuration(spec.duration ?? defaults.duration);
      const easing = resolveEasing(spec.easing ?? defaults.easing);
      const stagger = Number(spec.stagger) || 0;
      const delay = Number(spec.delay) || 0;
      const start0 = startFor(position, prevStart, prevEnd);
      const kf = frames(spec.from, spec.to);
      let stepEnd = start0;
      els.forEach((el, i) => {
        const start = start0 + delay + i * stagger;
        stepEnd = Math.max(stepEnd, start + dur);
        if (!kf || typeof el.animate !== 'function') return;
        const anim = el.animate(kf, { duration: dur, easing, fill: 'both' });
        anim.pause();
        anim.currentTime = 0;
        entries.push({ anim, start, dur });
      });
      prevStart = start0;
      prevEnd = stepEnd;
      total = Math.max(total, stepEnd);
      return tl;
    },
    play: () => run(1),
    reverse: () => run(-1),
    pause() { stop(); return tl; },
    restart() { time = 0; return run(1); },
    /** Jump to a time in ms. Pauses. */
    seek(ms) { stop(); time = clamp(Number(ms) || 0, 0, total); apply(time); return tl; },
    /** Get progress (0..1), or set it to scrub. */
    progress(p) {
      if (p === undefined) return total ? time / total : 0;
      return tl.seek(clamp(p, 0, 1) * total);
    },
    destroy() {
      stop(); settle();
      for (const e of entries) e.anim.cancel?.();
      entries.length = 0; total = 0; time = 0;
    },
    get duration() { return total; },
    get time() { return time; },
    get playing() { return playing; },
  };
  return tl;
}
