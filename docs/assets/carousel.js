// Carousel: swap one page for another inside a frame that stays put, the way an
// Android app switches screens. Built for "a phone mockup whose screen changes".
//
//   import { carousel } from '@freelysta/motion/carousel';
//   import '@freelysta/motion/css';
//
//   const c = carousel(document.querySelector('.phone-screen'), { type: 'slide' });
//   c.next();            // forward: the new page slides in over the old one
//   c.prev();            // back:    the old page slides off to reveal the previous one
//   c.go(3);             // direction follows the index; or pass { direction: 'back' }
//
// The element's direct children are the pages (images, divs, anything). The
// element itself never moves, so a bezel, notch or border around it stays put.
// Each page stays in the DOM, so there is nothing to load when you switch.
//
// Types:
//   'slide' (default)  Android activity open/close: the new page slides in from
//                      the edge over the old one, which drifts back a little and
//                      dims. Going back runs it in reverse.
//   'axis'             Material "shared axis X": the old page fades out while
//                      moving 32px, then the new one fades in from the other side.
//   'fade'             Material "fade through": fade out, then fade in and settle
//                      from 92%.
//
// With reduced motion the page just changes, with no animation. Animation uses
// the Web Animations API; without it the page also just changes.

import { prefersReducedMotion } from './motion.js';
import { distance } from './tokens.js';
import { hasDom, clamp, resolveDuration, resolveEasing } from './util.js';

export const CAROUSEL_TYPES = ['slide', 'axis', 'fade'];

const ACTIVE = 'data-fm-active';
const MOVING = 'data-fm-moving';
const READY = 'data-fm-carousel-ready';

/** How far the old page drifts back under the new one in 'slide', as a share of the width. */
const PARALLAX = 28;
const DIM = 0.88;
const SHADOW = '0 0 28px rgba(0,0,0,0.28)';

const X = (v, unit = 'px') => `translate3d(${v}${unit},0,0)`;

/**
 * Keyframes for one page. `role` is 'in' (arriving) or 'out' (leaving),
 * `dir` is 'forward' or 'back'. Exported for tests and for custom players.
 */
export function carouselFrames(type, dir, role) {
  const s = dir === 'back' ? -1 : 1;

  if (type === 'axis') {
    const d = distance.lg;
    return role === 'out'
      ? [{ opacity: 1, transform: X(0), offset: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 0, transform: X(-s * d), offset: 1 }]
      : [{ opacity: 0, transform: X(s * d), offset: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 1, transform: X(0), offset: 1 }];
  }

  if (type === 'fade') {
    return role === 'out'
      ? [{ opacity: 1, offset: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 0, offset: 1 }]
      : [{ opacity: 0, transform: 'scale(0.92)', offset: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 1, transform: 'scale(1)', offset: 1 }];
  }

  // slide. Going forward the new page is on top and comes in from the right.
  // Going back the old page is on top and leaves to the right.
  const under = (shift) => ({ transform: X(shift, '%'), filter: `brightness(${shift === 0 ? 1 : DIM})` });
  if (dir === 'forward') {
    return role === 'in'
      ? [{ transform: X(100, '%'), boxShadow: SHADOW }, { transform: X(0, '%'), boxShadow: SHADOW }]
      : [under(0), under(-PARALLAX)];
  }
  return role === 'out'
    ? [{ transform: X(0, '%'), boxShadow: SHADOW }, { transform: X(100, '%'), boxShadow: SHADOW }]
    : [under(-PARALLAX), under(0)];
}

const idle = () => Promise.resolve(0);

/**
 * Turn `el` into a carousel. Its direct children are the pages.
 * Options: type ('slide'|'axis'|'fade'), duration, easing, index (start page, default 0),
 * loop (next() wraps from the last page to the first; default true),
 * onChange(index, { direction }).
 * Returns { index, count, go, next, prev, refresh, destroy }. go/next/prev resolve
 * to the new index once the animation has finished.
 */
export function carousel(el, options = {}) {
  if (!hasDom() || !el) {
    return { index: 0, count: 0, go: idle, next: idle, prev: idle, refresh() {}, destroy() {} };
  }

  const { type = 'slide', duration, easing, loop = true, onChange } = options;
  const pages = () => Array.from(el.children || []);
  let current = clamp(options.index ?? 0, 0, Math.max(0, pages().length - 1));
  let run = null;

  // Mark which page is on show. Hidden pages are also taken out of the
  // accessibility tree and the tab order, so only the visible screen is read out.
  const mark = () => {
    pages().forEach((page, i) => {
      if (i === current) {
        page.setAttribute(ACTIVE, '');
        page.removeAttribute('aria-hidden');
        page.removeAttribute('inert');
      } else {
        page.removeAttribute(ACTIVE);
        page.setAttribute('aria-hidden', 'true');
        page.setAttribute('inert', '');
      }
    });
  };

  const settle = () => { if (run) { const r = run; run = null; r.finish(); } };

  // The frame's layout (one grid cell, clipped) hangs off data-fm-carousel. Put it
  // in your markup so the first page is right before any JS runs; otherwise it is added here.
  const addedFrame = !el.hasAttribute('data-fm-carousel');
  if (addedFrame) el.setAttribute('data-fm-carousel', CAROUSEL_TYPES.includes(type) ? type : 'slide');
  el.setAttribute(READY, '');
  mark();

  async function go(to, opts = {}) {
    const list = pages();
    const n = list.length;
    if (!n) return current;
    const target = loop ? ((to % n) + n) % n : clamp(to, 0, n - 1);
    if (!Number.isFinite(target) || target === current) return current;

    const dir = opts.direction === 'back' || opts.direction === 'forward'
      ? opts.direction
      : (target > current ? 'forward' : 'back');
    const kind = CAROUSEL_TYPES.includes(opts.type) ? opts.type : (CAROUSEL_TYPES.includes(type) ? type : 'slide');
    const ms = resolveDuration(opts.duration ?? duration ?? 'base');
    const ease = resolveEasing(opts.easing ?? easing ?? 'standard');

    settle();   // a second tap mid-flight snaps the first transition to its end
    const from = list[current];
    const into = list[target];
    current = target;
    mark();
    onChange?.(current, { direction: dir });

    if (opts.animate === false || ms <= 0 || prefersReducedMotion() ||
        typeof from.animate !== 'function' || typeof into.animate !== 'function') {
      return current;
    }

    // Both pages stay visible while they move; the arriving one goes on top
    // when going forward, the leaving one when going back.
    from.setAttribute(MOVING, '');
    into.setAttribute(MOVING, '');
    from.style.zIndex = dir === 'forward' ? '1' : '2';
    into.style.zIndex = dir === 'forward' ? '2' : '1';

    const timing = { duration: ms, easing: ease, fill: 'both' };
    const anims = [
      from.animate(carouselFrames(kind, dir, 'out'), timing),
      into.animate(carouselFrames(kind, dir, 'in'), timing),
    ];
    const mine = {
      finish() {
        anims.forEach((a) => a.cancel());
        [from, into].forEach((p) => { p.removeAttribute(MOVING); p.style.zIndex = ''; });
      },
    };
    run = mine;
    await Promise.all(anims.map((a) => a.finished.catch(() => {})));
    if (run === mine) { run = null; mine.finish(); }
    return current;
  }

  return {
    get index() { return current; },
    get count() { return pages().length; },
    go,
    next: (opts) => go(current + 1, { ...opts, direction: 'forward' }),
    prev: (opts) => go(current - 1, { ...opts, direction: 'back' }),
    /** Call after you add or remove pages. */
    refresh() {
      settle();
      current = clamp(current, 0, Math.max(0, pages().length - 1));
      mark();
    },
    destroy() {
      settle();
      el.removeAttribute(READY);
      if (addedFrame) el.removeAttribute('data-fm-carousel');
      pages().forEach((page) => {
        ['data-fm-active', 'aria-hidden', 'inert'].forEach((a) => page.removeAttribute(a));
      });
    },
  };
}
