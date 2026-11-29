// Freelysta motion core. No dependencies, no build step, SSR-safe.
//
//   import { init } from '@freelysta/motion';
//   import '@freelysta/motion/css';
//   init();                        // once, on the client
//
// Then mark elements in your HTML:  <h2 data-fm="up">…</h2>

export const VARIANTS = ['up', 'down', 'left', 'right', 'fade', 'scale', 'pop', 'peek'];

const IN = 'fm-in';
const JS = 'fm-js';
const SELECTOR = '[data-fm],[data-fm-stagger]';

const hasDom = () => typeof document !== 'undefined' && typeof window !== 'undefined';

/** True when the visitor asked for reduced motion, or the page set data-fm-motion="off". */
export function prefersReducedMotion() {
  if (!hasDom()) return false;
  if (document.documentElement.getAttribute('data-fm-motion') === 'off') return true;
  return typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Force motion on or off for the whole page, or hand control back to the OS.
 * 'off' shows everything immediately; 'auto' follows prefers-reduced-motion.
 */
export function setMotion(mode) {
  if (!hasDom()) return;
  const root = document.documentElement;
  if (mode === 'off') root.setAttribute('data-fm-motion', 'off');
  else root.removeAttribute('data-fm-motion');
}

/** Give each direct child of a stagger container its position (--fm-i). */
export function staggerChildren(container) {
  const step = Number(container.getAttribute?.('data-fm-stagger'));
  if (Number.isFinite(step) && step > 0 && container.style?.setProperty) {
    container.style.setProperty('--fm-stagger-step', `${step}ms`);
  }
  const kids = Array.from(container.children || []);
  kids.forEach((child, i) => {
    child.style.setProperty('--fm-i', String(i));
    // children of a stagger container reveal "up" unless they say otherwise
    if (!child.hasAttribute('data-fm')) child.setAttribute('data-fm', 'up');
  });
  return kids;
}

function applyDelay(el) {
  const d = el.getAttribute('data-fm-delay');
  if (d != null && d !== '' && Number.isFinite(Number(d))) {
    el.style.setProperty('--fm-delay', `${Number(d)}ms`);
  }
}

function inViewport(el) {
  const r = el.getBoundingClientRect();
  const h = window.innerHeight || document.documentElement.clientHeight;
  return r.bottom > 0 && r.top < h;
}

/**
 * Start the motion system.
 *
 * Options
 *   root        element to watch (default: document)
 *   threshold   how much of an element must show before it reveals (default 0.12)
 *   rootMargin  trigger margin (default '0px 0px -6% 0px')
 *   watch       also pick up elements added later, e.g. after route changes (default true)
 *
 * Returns { refresh, destroy }.
 */
export function init(options = {}) {
  const noop = { refresh() {}, destroy() {} };
  if (!hasDom()) return noop;

  const {
    root = document,
    threshold = 0.12,
    rootMargin = '0px 0px -6% 0px',
    watch = true,
  } = options;

  const html = document.documentElement;
  const reduced = prefersReducedMotion();
  const seen = new WeakSet();
  let io = null;
  let mo = null;

  const reveal = (el) => el.classList.add(IN);

  if (!reduced && typeof IntersectionObserver === 'function') {
    io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        reveal(entry.target);
        io.unobserve(entry.target);
      }
    }, { threshold, rootMargin });
  }

  const register = (el) => {
    if (seen.has(el)) return;
    seen.add(el);

    // children are given their index and a default variant, then revealed like any other element
    if (el.hasAttribute('data-fm-stagger')) staggerChildren(el).forEach(register);
    if (!el.hasAttribute('data-fm')) return;   // a pure stagger container
    applyDelay(el);

    // Nothing to animate (reduced motion or no IntersectionObserver): show it.
    if (!io) return reveal(el);
    // Already on screen when we start (e.g. prerendered above-the-fold content):
    // never hide it, so there is no flash.
    if (!html.classList.contains(JS) && inViewport(el)) return reveal(el);
    io.observe(el);
  };

  const scan = (scope) => {
    const nodes = [];
    if (scope.matches && scope.matches(SELECTOR)) nodes.push(scope);
    scope.querySelectorAll(SELECTOR).forEach((n) => nodes.push(n));
    // containers first, so their children get indexes before they are observed
    nodes.sort((a, b) => Number(b.hasAttribute('data-fm-stagger')) - Number(a.hasAttribute('data-fm-stagger')));
    nodes.forEach(register);
  };

  scan(root);
  // Only now turn the hidden state on: everything on screen is already `fm-in`.
  if (!reduced) html.classList.add(JS);

  if (watch && typeof MutationObserver === 'function') {
    mo = new MutationObserver((records) => {
      for (const rec of records) {
        rec.addedNodes.forEach((node) => { if (node.nodeType === 1) scan(node); });
      }
    });
    mo.observe(root === document ? document.body : root, { childList: true, subtree: true });
  }

  return {
    refresh() { scan(root); },
    destroy() {
      io?.disconnect();
      mo?.disconnect();
      html.classList.remove(JS);
    },
  };
}
