// Parallax and scroll progress, driven by CSS variables.
//
//   import { parallax } from '@freelysta/motion/parallax';
//   parallax();                       // once, on the client
//
//   <div data-fm-parallax="0.2">…</div>            moves slower than the page (negative = faster)
//   <div data-fm-parallax="0.3" data-fm-parallax-axis="x">…</div>
//   <div data-fm-progress>…</div>                  just sets --fm-progress (0..1) for your own CSS
//
// Elements get --fm-py / --fm-px (px) and --fm-progress (0 as it enters at the
// bottom, 1 as it leaves at the top). Only elements near the viewport are
// updated, once per frame. Put data-fm-parallax on a wrapper, not on an element
// that also has data-fm, so the transforms never fight. Does nothing with
// reduced motion.

import { prefersReducedMotion } from './motion.js';
import { hasDom, clamp, raf } from './util.js';

const SELECTOR = '[data-fm-parallax],[data-fm-progress]';
const DEFAULT_SPEED = 0.2;

function speedOf(el) {
  if (!el.hasAttribute('data-fm-parallax')) return 0;
  const raw = el.getAttribute('data-fm-parallax');
  const n = raw === '' ? DEFAULT_SPEED : Number(raw);
  return Number.isFinite(n) ? clamp(n, -1, 1) : DEFAULT_SPEED;
}

export function parallax(options = {}) {
  const noop = { refresh() {}, update() {}, destroy() {} };
  if (!hasDom() || prefersReducedMotion()) return noop;
  const { root = document, watch = true } = options;

  const items = new Map();   // element -> { offset, visible }
  let io = null, mo = null, ticking = false, reducedApplied = false;

  const clear = (el) => {
    el.style.removeProperty('--fm-py');
    el.style.removeProperty('--fm-px');
    el.style.removeProperty('--fm-progress');
  };

  const update = () => {
    ticking = false;
    if (prefersReducedMotion()) {                 // switched on after init
      if (!reducedApplied) { items.forEach((s, el) => { clear(el); s.offset = 0; }); reducedApplied = true; }
      return;
    }
    reducedApplied = false;
    const vh = window.innerHeight || document.documentElement.clientHeight || 0;
    items.forEach((s, el) => {
      if (!s.visible) return;
      const r = el.getBoundingClientRect();
      const progress = clamp((vh - r.top) / (vh + r.height || 1), 0, 1);
      el.style.setProperty('--fm-progress', progress.toFixed(3));
      const speed = speedOf(el);
      if (!speed) return;
      const center = r.top + r.height / 2 - s.offset;           // where it would be untransformed
      const offset = Math.round((vh / 2 - center) * speed * 10) / 10;
      s.offset = offset;
      const axisX = el.getAttribute('data-fm-parallax-axis') === 'x';
      el.style.setProperty(axisX ? '--fm-px' : '--fm-py', `${offset}px`);
    });
  };
  const schedule = () => { if (!ticking) { ticking = true; raf(update); } };

  if (typeof IntersectionObserver === 'function') {
    io = new IntersectionObserver((entries) => {
      for (const e of entries) { const s = items.get(e.target); if (s) s.visible = e.isIntersecting; }
      schedule();
    }, { rootMargin: '25% 0px 25% 0px' });
  }

  const register = (el) => {
    if (items.has(el)) return;
    items.set(el, { offset: 0, visible: !io });
    io?.observe(el);
  };
  const scan = (scope) => {
    if (scope.matches && scope.matches(SELECTOR)) register(scope);
    scope.querySelectorAll(SELECTOR).forEach(register);
  };

  scan(root);
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  if (watch && typeof MutationObserver === 'function') {
    mo = new MutationObserver((records) => {
      for (const rec of records) rec.addedNodes.forEach((n) => { if (n.nodeType === 1) scan(n); });
      schedule();
    });
    mo.observe(root === document ? document.body : root, { childList: true, subtree: true });
  }
  update();

  return {
    refresh() { scan(root); schedule(); },
    update,
    destroy() {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      io?.disconnect(); mo?.disconnect();
      items.forEach((s, el) => clear(el));
      items.clear();
    },
  };
}
