import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const css = fs.readFileSync(path.join(root, 'dist/motion.css'), 'utf8');
const tokens = JSON.parse(fs.readFileSync(path.join(root, 'tokens/motion.json'), 'utf8'));
const { VARIANTS } = await import('../src/core.js');

test('every token becomes a CSS variable', () => {
  for (const k of Object.keys(tokens.duration)) assert.match(css, new RegExp(`--fm-dur-${k}: ${tokens.duration[k]}ms`));
  for (const k of Object.keys(tokens.easing)) assert.ok(css.includes(`--fm-ease-${k}: ${tokens.easing[k]}`), k);
  for (const k of Object.keys(tokens.distance)) assert.match(css, new RegExp(`--fm-dist-${k}: ${tokens.distance[k]}px`));
  assert.match(css, new RegExp(`--fm-stagger-step: ${tokens.stagger.step}ms`));
});

test('durations ascend and distances ascend', () => {
  const asc = (o) => Object.values(o).every((v, i, a) => i === 0 || v > a[i - 1]);
  assert.ok(asc(tokens.duration), 'duration');
  assert.ok(asc(tokens.distance), 'distance');
});

test('every reveal variant has a CSS rule', () => {
  for (const v of VARIANTS) assert.ok(css.includes(`[data-fm="${v}"]`), `missing CSS for ${v}`);
});

test('nothing is hidden unless the JS core is running (fm-js gate)', () => {
  // every rule that sets opacity:0 must be behind .fm-js
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');   // keyframes only run once something plays them
  const rules = [...noComments.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
  const hiding = rules.filter(([, , body]) => /opacity:\s*0;/.test(body));
  assert.ok(hiding.length > 0, 'expected a hidden state');
  for (const [, sel] of hiding) assert.ok(sel.includes('.fm-js'), `ungated hide: ${sel.trim()}`);
});

test('reduced motion shows content and stops loops, via media query and data-fm-motion="off"', () => {
  const media = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
  assert.match(media, /opacity:\s*1;\s*transform:\s*none/);
  assert.match(media, /transition:\s*none/);
  assert.match(media, /\.fm-bob, \.fm-sparkle \{ animation: none/);
  assert.match(css, /html\[data-fm-motion="off"\] \[data-fm\] \{ transition: none/);
  assert.match(css, /html\[data-fm-motion="off"\] \.fm-bob/);
});

// ---- core behaviour, against a tiny fake DOM ---------------------------------
function fakeEl({ top = 2000, stagger } = {}) {
  const attrs = new Map(); const classes = new Set(); const style = new Map();
  const el = {
    nodeType: 1, children: [],
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c) },
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
    removeAttribute: (k) => attrs.delete(k),
    hasAttribute: (k) => attrs.has(k),
    matches: () => false,
    querySelectorAll: () => [],
    getBoundingClientRect: () => ({ top, bottom: top + 100 }),
    style: { setProperty: (k, v) => style.set(k, v), get: (k) => style.get(k) },
    _classes: classes,
  };
  if (stagger !== undefined) el.setAttribute('data-fm-stagger', stagger);
  return el;
}

function setup({ reduced = false, els = [] } = {}) {
  const html = fakeEl();
  const observed = new Set(); let callback; let disconnected = 0;
  globalThis.window = { innerHeight: 800, matchMedia: () => ({ matches: reduced }) };
  globalThis.document = {
    documentElement: html, body: fakeEl(),
    querySelectorAll: () => els, matches: undefined,
  };
  globalThis.IntersectionObserver = class {
    constructor(cb) { callback = cb; }
    observe(el) { observed.add(el); }
    unobserve(el) { observed.delete(el); }
    disconnect() { disconnected++; observed.clear(); }
  };
  globalThis.MutationObserver = class { observe() {} disconnect() {} };
  return { html, observed, fire: (el) => callback([{ target: el, isIntersecting: true }]), get disconnected() { return disconnected; } };
}

test('content already on screen is never hidden; the rest waits for scroll', async () => {
  const above = fakeEl({ top: 100 }); above.setAttribute('data-fm', 'up');
  const below = fakeEl({ top: 3000 }); below.setAttribute('data-fm', 'up');
  const env = setup({ els: [above, below] });
  const { init } = await import('../src/core.js');
  init();
  assert.ok(above._classes.has('fm-in'), 'above the fold shown immediately');
  assert.ok(!below._classes.has('fm-in'));
  assert.ok(env.observed.has(below) && !env.observed.has(above));
  assert.ok(env.html._classes.has('fm-js'));
  env.fire(below);
  assert.ok(below._classes.has('fm-in'), 'revealed on scroll');
  assert.ok(!env.observed.has(below), 'only reveals once');
});

test('reduced motion: everything shown, fm-js never added', async () => {
  const a = fakeEl({ top: 3000 }); a.setAttribute('data-fm', 'pop');
  const env = setup({ reduced: true, els: [a] });
  const { init } = await import('../src/core.js');
  init();
  assert.ok(a._classes.has('fm-in'));
  assert.ok(!env.html._classes.has('fm-js'));
});

test('stagger gives children an index and a default variant', async () => {
  const container = fakeEl({ stagger: '90' });
  const kids = [fakeEl(), fakeEl(), fakeEl()];
  kids[1].setAttribute('data-fm', 'scale');
  container.children = kids;
  const env = setup({ els: [container] });
  const { init } = await import('../src/core.js');
  init();
  assert.deepEqual(kids.map((k) => k.style.get('--fm-i')), ['0', '1', '2']);
  assert.equal(kids[0].getAttribute('data-fm'), 'up');
  assert.equal(kids[1].getAttribute('data-fm'), 'scale', 'own variant kept');
  assert.equal(container.style.get('--fm-stagger-step'), '90ms');
  assert.ok(kids.every((k) => env.observed.has(k)), 'children are watched for reveal');
  kids.forEach((k) => env.fire(k));
  assert.ok(kids.every((k) => k._classes.has('fm-in')), 'and revealed');
});

test('data-fm-delay becomes --fm-delay; destroy cleans up', async () => {
  const a = fakeEl({ top: 3000 }); a.setAttribute('data-fm', 'fade'); a.setAttribute('data-fm-delay', '240');
  const env = setup({ els: [a] });
  const { init } = await import('../src/core.js');
  const m = init();
  assert.equal(a.style.get('--fm-delay'), '240ms');
  m.destroy();
  assert.ok(!env.html._classes.has('fm-js'));
  assert.ok(env.disconnected >= 1);
});

test('init is a no-op on the server', async () => {
  delete globalThis.window; delete globalThis.document;
  const { init } = await import('../src/core.js');
  assert.doesNotThrow(() => init().destroy());
});

test('new CSS: parallax, drag and route transitions are covered, and honour reduced motion', () => {
  assert.match(css, /\[data-fm-parallax\] \{[^}]*translate3d\(var\(--fm-px/);
  assert.match(css, /\[data-fm-drag\] \{[^}]*touch-action: none/);
  for (const t of ['fade', 'slide', 'rise']) assert.ok(css.includes(`html[data-fm-route="${t}"]::view-transition-new(root)`), t);
  assert.ok(css.includes('[data-fm-route-dir="back"]'));
  const media = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
  assert.match(media, /\[data-fm-parallax\] \{ transform: none/);
  assert.match(media, /::view-transition-old\(\*\)[^}]*animation: none !important/);
  assert.match(css, /html\[data-fm-motion="off"\] \[data-fm-parallax\] \{ transform: none/);
  assert.match(css, /html\[data-fm-motion="off"\]::view-transition-new\(\*\) \{ animation: none !important/);
});

test('package exports point at files that exist, with types', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  for (const m of ['timeline', 'parallax', 'gestures', 'route', 'react']) {
    const e = pkg.exports[`./${m}`];
    assert.ok(e, `export ./${m}`);
    for (const f of [e.default, e.types]) assert.ok(fs.existsSync(path.join(root, f)), f);
  }
});
