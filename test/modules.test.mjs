import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { fakeEl, installEnv, removeEnv, sleep } from './helpers.mjs';

afterEach(removeEnv);

// ============================== timeline =====================================
function animEl() {
  const el = fakeEl();
  el.anims = [];
  el.animate = (kf, opts) => {
    const anim = { kf, opts, currentTime: 0, pause() {}, cancel() { this.cancelled = true; } };
    el.anims.push(anim);
    return anim;
  };
  return el;
}

test('timeline: positions, stagger and total duration', async () => {
  installEnv();
  const { timeline } = await import('../src/timeline.js');
  const [a, b, c, d] = [animEl(), animEl(), animEl(), animEl()];
  const tl = timeline()
    .add(a, { from: { y: 20, opacity: 0 }, to: { y: 0, opacity: 1 }, duration: 100, easing: 'linear' })
    .add(b, { to: { opacity: 1 }, duration: 100 }, '<+20')
    .add([c, d], { to: { scale: 1 }, duration: 50, stagger: 30 }, '-=40')
    .add(a, { to: { opacity: 1 }, duration: 10 }, 500);
  assert.equal(tl.duration, 510);           // last step is absolute: 500 + 10

  tl.seek(60);
  assert.equal(a.anims[0].currentTime, 60);
  assert.equal(b.anims[0].currentTime, 40);  // starts at 20
  assert.equal(c.anims[0].currentTime, 0);   // starts at 80, clamped
  tl.seek(160);
  assert.equal(a.anims[0].currentTime, 100); // clamped to its duration
  assert.equal(c.anims[0].currentTime, 50);
  assert.equal(d.anims[0].currentTime, 50);  // starts at 110
});

test('timeline: steps run one after another by default', async () => {
  installEnv();
  const { timeline } = await import('../src/timeline.js');
  const [a, b, c] = [animEl(), animEl(), animEl()];
  const tl = timeline().add(a, { to: { opacity: 1 }, duration: 100 }).add(b, { to: { opacity: 1 }, duration: 50 }).add(c, { to: { opacity: 1 }, duration: 30 }, '+=20');
  assert.equal(tl.duration, 200);                // 100 + 50 + 20 gap + 30
  tl.seek(120);
  assert.equal(b.anims[0].currentTime, 20);      // b starts at 100
  assert.equal(c.anims[0].currentTime, 0);       // c starts at 170
});

test('timeline: keyframes are normalised so both ends share transform functions', async () => {
  installEnv();
  const { timeline } = await import('../src/timeline.js');
  const el = animEl();
  timeline().add(el, { from: { y: 20, scale: 0.9, opacity: 0 }, to: { y: 0, opacity: 1 }, easing: 'bounce' });
  const { kf, opts } = el.anims[0];
  assert.equal(kf[0].transform, 'translate(0px, 20px) scale(0.9)');
  assert.equal(kf[1].transform, 'translate(0px, 0px) scale(1)');
  assert.equal(kf[0].opacity, 0);
  assert.equal(opts.easing, 'cubic-bezier(0.34, 1.56, 0.64, 1)');   // token name resolved
  assert.equal(opts.duration, 700);                                  // default = reveal token
  assert.equal(opts.fill, 'both');
});

test('timeline: plays forward and back on one clock, resolving at each end', async () => {
  const env = installEnv();
  const { timeline } = await import('../src/timeline.js');
  const el = animEl();
  const progress = [];
  const tl = timeline({ onUpdate: (p) => progress.push(p) }).add(el, { to: { opacity: 1 }, duration: 200 });

  let done = false;
  const p = tl.play().then(() => { done = true; });
  assert.ok(tl.playing);
  env.frame(0);        // first frame only sets the clock
  env.frame(100);
  assert.equal(tl.time, 100);
  assert.equal(el.anims[0].currentTime, 100);
  await sleep(0); assert.equal(done, false);
  env.frame(500);      // overshoots, clamps and finishes
  await p;
  assert.equal(tl.time, 200);
  assert.ok(!tl.playing);
  assert.equal(env.pending(), 0);

  const back = tl.reverse();
  env.frame(1000); env.frame(1120);
  assert.equal(tl.time, 80);
  env.frame(2000);
  await back;
  assert.equal(tl.time, 0);
  assert.ok(progress.includes(0.5));
});

test('timeline: pause stops the clock; progress() scrubs; restart replays', async () => {
  const env = installEnv();
  const { timeline } = await import('../src/timeline.js');
  const el = animEl();
  const tl = timeline().add(el, { to: { opacity: 1 }, duration: 400 });
  tl.play(); env.frame(0); env.frame(100);
  tl.pause();
  assert.equal(env.pending(), 0);
  env.frame(900);
  assert.equal(tl.time, 100, 'paused time does not move');
  tl.progress(0.5);
  assert.equal(tl.time, 200);
  assert.equal(tl.progress(), 0.5);
  tl.restart(); env.frame(2000); env.frame(2050);
  assert.equal(tl.time, 50);
  tl.destroy();
  assert.ok(el.anims[0].cancelled);
});

test('timeline: reduced motion jumps straight to the end and resolves', async () => {
  const env = installEnv({ reduced: true });
  const { timeline } = await import('../src/timeline.js');
  const el = animEl();
  const tl = timeline().add(el, { to: { opacity: 1 }, duration: 500 });
  await tl.play();
  assert.equal(tl.time, 500);
  assert.equal(el.anims[0].currentTime, 500);
  assert.equal(env.pending(), 0, 'no animation frames scheduled');
  await tl.reverse();
  assert.equal(tl.time, 0);
});

test('timeline: selectors resolve at add time; elements without animate() are skipped safely', async () => {
  installEnv();
  const a = animEl(); const plain = fakeEl();
  document.querySelectorAll = (sel) => (sel === '.x' ? [a, plain] : []);
  const { timeline } = await import('../src/timeline.js');
  const tl = timeline().add('.x', { to: { opacity: 1 }, duration: 100, stagger: 10 }).add('.none', { to: { opacity: 1 } });
  assert.equal(a.anims.length, 1);
  assert.equal(tl.duration, 110);
});

// ============================== parallax =====================================
async function startParallax(els, { reduced = false } = {}) {
  const env = installEnv({ reduced });
  document.body.querySelectorAll = () => [];
  const root = fakeEl(); root.querySelectorAll = (sel) => (sel.includes('data-fm') ? els : []);
  const { parallax } = await import('../src/parallax.js');
  return { env, handle: parallax({ root, watch: false }) };
}

test('parallax: sets --fm-py and --fm-progress, with the sign convention (positive lags, negative leads)', async () => {
  const slow = fakeEl({ 'data-fm-parallax': '0.2' }, { top: 700, height: 100 });
  const fast = fakeEl({ 'data-fm-parallax': '-0.5' }, { top: 700, height: 100 });
  const { env, handle } = await startParallax([slow, fast]);
  // vh 800: center 750 => offset = (400 - 750) * speed
  assert.equal(slow._props.get('--fm-py'), '-70px');
  assert.equal(fast._props.get('--fm-py'), '175px');
  assert.equal(slow._props.get('--fm-progress'), '0.111');   // (800-700)/(800+100)
  assert.equal(env.pending(), 0);
  handle.destroy();
  assert.equal(slow._props.size, 0, 'destroy removes the variables');
});

test('parallax: axis x, progress-only elements, and invisible elements are left alone', async () => {
  const x = fakeEl({ 'data-fm-parallax': '0.3', 'data-fm-parallax-axis': 'x' }, { top: 700, height: 100 });
  const only = fakeEl({ 'data-fm-progress': '' }, { top: 400, height: 200 });
  const { handle } = await startParallax([x, only]);
  assert.ok(x._props.has('--fm-px') && !x._props.has('--fm-py'));
  assert.ok(only._props.has('--fm-progress') && !only._props.has('--fm-py') && !only._props.has('--fm-px'));
  handle.destroy();
});

test('parallax: only elements the IntersectionObserver reports as near are updated, once per frame', async () => {
  const el = fakeEl({ 'data-fm-parallax': '0.2' }, { top: 5000, height: 100 });
  const env = installEnv();
  let cb;
  globalThis.IntersectionObserver = class { constructor(f) { cb = f; } observe() {} disconnect() {} };
  const root = fakeEl(); root.querySelectorAll = () => [el];
  const { parallax } = await import('../src/parallax.js');
  const handle = parallax({ root, watch: false });
  assert.equal(el._props.size, 0, 'off-screen: untouched');
  el._rect.top = 600;
  cb([{ target: el, isIntersecting: true }]);
  window.listeners; // scroll also schedules, but only one frame is queued
  window._listeners.get('scroll').forEach((fn) => fn());
  assert.equal(env.pending(), 1);
  env.frame(0);
  assert.ok(el._props.has('--fm-py'));
  handle.destroy();
  assert.equal(window.listenerCount(), 0);
});

test('parallax: reduced motion does nothing at all', async () => {
  const el = fakeEl({ 'data-fm-parallax': '0.2' }, { top: 700, height: 100 });
  const { handle } = await startParallax([el], { reduced: true });
  assert.equal(el._props.size, 0);
  assert.equal(window.listenerCount(), 0);
  handle.destroy();
});

// ============================== gestures =====================================
const down = (el, x, y, t = 0, id = 1) => el.dispatch('pointerdown', { clientX: x, clientY: y, timeStamp: t, pointerId: id });
const move = (el, x, y, t = 0, id = 1) => el.dispatch('pointermove', { clientX: x, clientY: y, timeStamp: t, pointerId: id });
const up = (el, x, y, t = 0, id = 1) => el.dispatch('pointerup', { clientX: x, clientY: y, timeStamp: t, pointerId: id });

test('swipe: direction, threshold, speed limit and axis filter', async () => {
  installEnv();
  const { swipe } = await import('../src/gestures.js');
  const el = fakeEl(); const got = [];
  const off = swipe(el, (i) => got.push(i.direction));
  down(el, 0, 0, 0); up(el, 90, 10, 200);   assert.deepEqual(got, ['right']);
  down(el, 0, 0, 0); up(el, -90, 10, 200);  assert.deepEqual(got, ['right', 'left']);
  down(el, 0, 0, 0); up(el, 5, -80, 200);   assert.deepEqual(got, ['right', 'left', 'up']);
  down(el, 0, 0, 0); up(el, 20, 0, 100);    assert.equal(got.length, 3, 'too short');
  down(el, 0, 0, 0); up(el, 200, 0, 2000);  assert.equal(got.length, 3, 'too slow');
  off();
  assert.equal(el.listenerCount(), 0);

  const el2 = fakeEl(); const got2 = [];
  swipe(el2, (i) => got2.push(i.direction), { axis: 'x' });
  down(el2, 0, 0, 0); up(el2, 5, 120, 100);  assert.equal(got2.length, 0, 'vertical ignored on an x swipe');
  down(el2, 0, 0, 0); up(el2, 120, 5, 100);  assert.deepEqual(got2, ['right']);
  assert.equal(el2.style.touchAction, 'pan-y', 'vertical scrolling is left alone');
});

test('tap and doubleTap', async () => {
  installEnv();
  const { tap, doubleTap } = await import('../src/gestures.js');
  const el = fakeEl(); let taps = 0, doubles = 0;
  tap(el, () => taps++); doubleTap(el, () => doubles++);
  down(el, 5, 5, 0); up(el, 6, 5, 80);      assert.equal(taps, 1);
  down(el, 5, 5, 150); up(el, 5, 5, 200);   assert.equal(doubles, 1, 'second quick tap in place');
  down(el, 5, 5, 1000); up(el, 5, 5, 1050); assert.equal(doubles, 1, 'a third, much later, is a new first tap');
  down(el, 0, 0, 2000); move(el, 40, 0, 2020); up(el, 40, 0, 2040);
  assert.equal(taps, 3, 'a drag is not a tap');
});

test('longPress fires after the delay and is cancelled by moving or releasing early', async () => {
  installEnv();
  const { longPress } = await import('../src/gestures.js');
  const el = fakeEl(); let n = 0;
  const off = longPress(el, () => n++, { delay: 30 });
  down(el, 0, 0); await sleep(60);            assert.equal(n, 1);
  down(el, 0, 0); up(el, 0, 0); await sleep(60);   assert.equal(n, 1, 'released early');
  down(el, 0, 0); move(el, 50, 0); await sleep(60); assert.equal(n, 1, 'moved away');
  off();
});

test('drag: follows the pointer, honours axis and bounds, snaps back', async () => {
  installEnv();
  const { drag } = await import('../src/gestures.js');
  const log = [];
  const el = fakeEl();
  const off = drag(el, { bounds: { left: -50, right: 50 }, snapBack: true, onEnd: (s) => log.push(s) });
  down(el, 10, 10, 0);
  assert.ok(el.hasAttribute('data-fm-dragging'));
  move(el, 40, 30, 16);
  assert.equal(el.style.transform, 'translate3d(30px, 20px, 0)');
  move(el, 200, 30, 32);
  assert.equal(el.style.transform, 'translate3d(50px, 20px, 0)', 'clamped by bounds');
  up(el, 200, 30, 48);
  assert.ok(!el.hasAttribute('data-fm-dragging'));
  assert.equal(el.style.transform, '', 'snapped home');
  assert.match(el.style.transition, /--fm-ease-bounce/);
  assert.equal(log[0].x, 50); assert.equal(log[0].snapped, true);
  off();

  const ex = fakeEl();
  const offX = drag(ex, { axis: 'x' });
  down(ex, 0, 0); move(ex, 20, 99);
  assert.equal(ex.style.transform, 'translate3d(20px, 0px, 0)', 'y is locked');
  up(ex, 20, 99);
  assert.equal(ex.style.transform, 'translate3d(20px, 0px, 0)', 'stays where dropped without snapBack');
  offX.reset();
  assert.equal(ex.style.transform, '');
  offX();
});

test('drag: with reduced motion the snap back is instant', async () => {
  installEnv({ reduced: true });
  const { drag } = await import('../src/gestures.js');
  const el = fakeEl(); const off = drag(el, { snapBack: true });
  down(el, 0, 0); move(el, 30, 0); up(el, 30, 0);
  assert.equal(el.style.transition, 'none');
  assert.equal(el.style.transform, '');
  off();
});

test('pinch: two pointers give a relative scale; ctrl+wheel works on desktop', async () => {
  installEnv();
  const { pinch } = await import('../src/gestures.js');
  const el = fakeEl(); const scales = []; const ended = [];
  const off = pinch(el, (i) => scales.push(Math.round(i.scale * 100) / 100), { onEnd: (i) => ended.push(Math.round(i.scale * 100) / 100) });
  down(el, 0, 0, 0, 1); down(el, 100, 0, 0, 2);
  move(el, 200, 0, 10, 2);          // spread 100 -> 200
  move(el, 150, 0, 20, 2);          // back to 150
  up(el, 150, 0, 30, 2);
  assert.deepEqual(scales, [2, 1.5]);
  assert.deepEqual(ended, [1.5]);

  let prevented = false;
  el.dispatch('wheel', { ctrlKey: true, deltaY: -100, preventDefault() { prevented = true; } });
  assert.ok(prevented);
  assert.equal(scales.at(-1), 2.72);
  el.dispatch('wheel', { ctrlKey: false, deltaY: -100 });
  assert.equal(scales.length, 3, 'plain scrolling is ignored');
  off();
});

test('gestures(): wires [data-fm-drag] elements and cleans up', async () => {
  const env = installEnv();
  const a = fakeEl({ 'data-fm-drag': 'x', 'data-fm-snap': '' });
  const root = fakeEl(); root.querySelectorAll = (s) => (s === '[data-fm-drag]' ? [a] : []);
  const { gestures } = await import('../src/gestures.js');
  const g = gestures({ root, watch: false });
  assert.ok(a.listenerCount() > 0);
  down(a, 0, 0); move(a, 30, 50); up(a, 30, 50);
  assert.equal(a.style.transform, '', 'data-fm-snap springs home');
  g.destroy();
  assert.equal(a.listenerCount(), 0);
  void env;
});

// ============================== route ========================================
test('route: reduced motion just runs the update, never starting a transition', async () => {
  installEnv({ reduced: true });
  let started = 0;
  document.startViewTransition = () => { started++; throw new Error('should not run'); };
  const container = fakeEl();
  container.animate = () => { started++; throw new Error('should not run'); };
  const { transition } = await import('../src/route.js');
  let ran = 0;
  assert.equal(await transition(() => { ran++; }), 'none');
  assert.equal(await transition(() => { ran++; }, { native: false, container }), 'none');
  assert.equal(ran, 2);
  assert.equal(started, 0);
});

test('route: uses View Transitions when available, sets and clears the data attributes', async () => {
  const env = installEnv();
  const named = fakeEl({ 'data-fm-name': 'hero' });
  document.querySelectorAll = (s) => (s === '[data-fm-name]' ? [named] : []);
  const seen = {};
  document.startViewTransition = (cb) => {
    seen.type = env.html.getAttribute('data-fm-route');
    seen.dir = env.html.getAttribute('data-fm-route-dir');
    const done = Promise.resolve().then(cb);
    return { updateCallbackDone: done, finished: done };
  };
  const { transition } = await import('../src/route.js');
  let ran = false;
  const mode = await transition(() => { ran = true; }, { type: 'slide', direction: 'back', duration: 500 });
  assert.equal(mode, 'view-transition');
  assert.ok(ran);
  assert.deepEqual(seen, { type: 'slide', dir: 'back' });
  assert.equal(named.style.viewTransitionName, 'hero');
  assert.equal(env.html.getAttribute('data-fm-route'), null, 'cleaned up');
  assert.equal(env.html._props.has('--fm-route-dur'), false);
});

test('route: falls back to fading the container out, updating, then fading in', async () => {
  installEnv();
  const order = [];
  const container = fakeEl();
  container.animate = (kf) => {
    order.push(kf[0].opacity === 1 ? 'out' : 'in');
    return { finished: Promise.resolve(), cancel() {} };
  };
  const { transition } = await import('../src/route.js');
  const mode = await transition(() => { order.push('update'); }, { native: false, container, type: 'rise' });
  assert.equal(mode, 'fallback');
  assert.deepEqual(order, ['out', 'update', 'in']);
});

test('route: no animate() support still updates; a failing update rejects and cleans up', async () => {
  const env = installEnv();
  const { transition } = await import('../src/route.js');
  let ran = 0;
  assert.equal(await transition(() => { ran++; }, { native: false, container: fakeEl() }), 'none');
  assert.equal(ran, 1);

  document.startViewTransition = (cb) => {
    const done = Promise.resolve().then(cb);
    done.catch(() => {});
    return { updateCallbackDone: done, finished: done };
  };
  await assert.rejects(() => transition(() => { throw new Error('boom'); }), /boom/);
  assert.equal(env.html.getAttribute('data-fm-route'), null);
});

test('route: nothing breaks without a DOM', async () => {
  const { transition, supportsViewTransitions } = await import('../src/route.js');
  assert.equal(supportsViewTransitions(), false);
  let ran = 0;
  await transition(() => { ran++; });
  assert.equal(ran, 1);
});

// ============================== carousel =====================================
function page() {
  const el = fakeEl();
  el.anims = [];
  el.animate = (kf, opts) => {
    let end;
    const finished = new Promise((r) => { end = r; });
    const a = { kf, opts, finished, end, cancelled: false, cancel() { a.cancelled = true; end(); } };
    el.anims.push(a);
    return a;
  };
  return el;
}
const frameOf = (n) => { const el = fakeEl(); el.children = Array.from({ length: n }, page); return el; };
const endAll = (...pages) => pages.forEach((p) => p.anims.forEach((a) => a.end()));
const isOn = (p) => p.hasAttribute('data-fm-active');

test('carousel: marks the first page active and hides the rest from assistive tech', async () => {
  installEnv();
  const { carousel } = await import('../src/carousel.js');
  const el = frameOf(3);
  const c = carousel(el);
  assert.equal(c.index, 0);
  assert.equal(c.count, 3);
  assert.equal(el.hasAttribute('data-fm-carousel-ready'), true);
  assert.equal(el.getAttribute('data-fm-carousel'), 'slide', 'the frame attribute the CSS needs is added when missing');
  assert.deepEqual(el.children.map(isOn), [true, false, false]);
  assert.equal(el.children[0].getAttribute('aria-hidden'), null);
  assert.equal(el.children[1].getAttribute('aria-hidden'), 'true');
  assert.equal(el.children[1].hasAttribute('inert'), true);
});

test('carousel: going forward slides the new page in over the old one, then cleans up', async () => {
  installEnv();
  const { carousel } = await import('../src/carousel.js');
  const el = frameOf(3);
  const seen = [];
  const c = carousel(el, { onChange: (i, info) => seen.push([i, info.direction]) });
  const [a, b] = el.children;
  const done = c.go(1);

  assert.deepEqual(seen, [[1, 'forward']]);
  assert.equal(c.index, 1, 'the index is updated straight away');
  assert.equal(a.hasAttribute('data-fm-moving'), true);
  assert.equal(b.hasAttribute('data-fm-moving'), true);
  assert.equal(b.style.zIndex, '2', 'the arriving page is on top');
  assert.equal(a.style.zIndex, '1');
  assert.match(b.anims[0].kf[0].transform, /translate3d\(100%/, 'arrives from the right edge');
  assert.match(a.anims[0].kf[1].transform, /translate3d\(-28%/, 'the old page drifts back');
  assert.equal(b.anims[0].opts.fill, 'both');
  assert.equal(b.anims[0].opts.duration, 350);

  endAll(a, b);
  assert.equal(await done, 1);
  assert.equal(a.hasAttribute('data-fm-moving'), false);
  assert.equal(b.style.zIndex, '');
  assert.equal(a.anims[0].cancelled, true, 'the finished animation is removed so styles are the real ones');
  assert.deepEqual(el.children.map(isOn), [false, true, false]);
});

test('carousel: going back reverses it, with the old page on top leaving to the right', async () => {
  installEnv();
  const { carousel } = await import('../src/carousel.js');
  const el = frameOf(3);
  const c = carousel(el, { index: 2 });
  const [, b, last] = el.children;
  const done = c.prev();
  assert.equal(c.index, 1);
  assert.equal(last.style.zIndex, '2', 'the page leaving is on top when going back');
  assert.match(last.anims[0].kf[1].transform, /translate3d\(100%/);
  assert.match(b.anims[0].kf[0].transform, /translate3d\(-28%/);
  endAll(b, last);
  await done;
});

test('carousel: next() and prev() wrap when looping and clamp when not', async () => {
  installEnv();
  const { carousel } = await import('../src/carousel.js');
  const looping = frameOf(3);
  const dirs = [];
  const c2 = carousel(looping, { index: 2, onChange: (i, info) => dirs.push([i, info.direction]) });
  c2.next(); // 2 -> 0, still "forward"
  assert.deepEqual(dirs, [[0, 'forward']]);
  endAll(...looping.children);
  c2.prev(); // 0 -> 2, still "back"
  assert.deepEqual(dirs[1], [2, 'back']);
  endAll(...looping.children);

  const flat = frameOf(3);
  const f = carousel(flat, { loop: false });
  assert.equal(await f.prev(), 0, 'no page before the first');
  assert.equal(flat.children[0].anims.length, 0, 'nothing animates when nothing changes');
  await f.go(99, { animate: false });
  assert.equal(f.index, 2, 'out of range clamps to the last page');
});

test('carousel: a second change mid-flight snaps the first one to its end', async () => {
  installEnv();
  const { carousel } = await import('../src/carousel.js');
  const el = frameOf(4);
  const c = carousel(el);
  const [a, b, d] = el.children;
  c.go(1);
  c.go(2);
  assert.equal(a.anims[0].cancelled, true);
  assert.equal(b.anims[0].cancelled, true, 'the first transition was cancelled, not left running');
  assert.equal(a.hasAttribute('data-fm-moving'), false);
  assert.equal(b.hasAttribute('data-fm-moving'), true, 'b is leaving now');
  assert.equal(d.hasAttribute('data-fm-moving'), true);
  assert.deepEqual(el.children.map(isOn), [false, false, true, false]);
  endAll(b, d);
});

test('carousel: reduced motion changes the page with no animation at all', async () => {
  installEnv({ reduced: true });
  const { carousel } = await import('../src/carousel.js');
  const el = frameOf(2);
  const c = carousel(el);
  assert.equal(await c.next(), 1);
  assert.equal(el.children[0].anims.length + el.children[1].anims.length, 0);
  assert.deepEqual(el.children.map(isOn), [false, true]);
  assert.equal(el.children[1].hasAttribute('data-fm-moving'), false);
});

test('carousel: data-fm-motion="off", animate:false and a missing animate() all just switch', async () => {
  const env = installEnv();
  const { carousel } = await import('../src/carousel.js');
  const el = frameOf(3);
  const c = carousel(el);
  env.html.setAttribute('data-fm-motion', 'off');
  await c.next();
  env.html.removeAttribute('data-fm-motion');
  await c.next({ animate: false });
  assert.equal(c.index, 2);
  assert.equal(el.children.reduce((n, p) => n + p.anims.length, 0), 0);

  const bare = fakeEl();
  bare.children = [fakeEl(), fakeEl()];
  const b = carousel(bare);
  assert.equal(await b.next(), 1, 'pages without animate() still switch');
});

test('carousel: axis and fade shapes (fade out first, then in; axis moves by the lg distance)', async () => {
  installEnv();
  const { carouselFrames, CAROUSEL_TYPES } = await import('../src/carousel.js');
  const { distance } = await import('../src/tokens.js');
  assert.deepEqual([...CAROUSEL_TYPES], ['slide', 'axis', 'fade']);

  const out = carouselFrames('axis', 'forward', 'out');
  const inn = carouselFrames('axis', 'forward', 'in');
  assert.equal(out.find((k) => k.offset === 0.3).opacity, 0, 'the old page is gone by 30%');
  assert.equal(inn.find((k) => k.offset === 0.3).opacity, 0, 'the new page has not started appearing yet');
  assert.match(out.at(-1).transform, new RegExp(`translate3d\\(-${distance.lg}px`));
  assert.match(inn[0].transform, new RegExp(`translate3d\\(${distance.lg}px`));
  assert.match(carouselFrames('axis', 'back', 'in')[0].transform, new RegExp(`translate3d\\(-${distance.lg}px`), 'back mirrors it');

  const fade = carouselFrames('fade', 'forward', 'in');
  assert.equal(fade[0].transform, 'scale(0.92)');
  assert.equal(fade.at(-1).transform, 'scale(1)');
});

test('carousel: a per-call type, duration and easing override the options', async () => {
  installEnv();
  const { carousel } = await import('../src/carousel.js');
  const el = frameOf(2);
  const c = carousel(el, { type: 'slide', duration: 500 });
  c.next({ type: 'fade', duration: 'fast', easing: 'bounce' });
  const into = el.children[1].anims[0];
  assert.equal(into.opts.duration, 220);
  assert.match(into.opts.easing, /cubic-bezier\(0\.34/);
  assert.equal(into.kf[0].transform, 'scale(0.92)', 'the fade-through keyframes were used');
  endAll(...el.children);
});

test('carousel: refresh() after pages change, destroy() removes everything it added', async () => {
  installEnv();
  const { carousel } = await import('../src/carousel.js');
  const el = frameOf(3);
  const c = carousel(el, { index: 2 });
  el.children.pop();
  c.refresh();
  assert.equal(c.index, 1, 'the index is pulled back into range');
  assert.equal(isOn(el.children[1]), true);

  c.destroy();
  assert.equal(el.hasAttribute('data-fm-carousel-ready'), false);
  assert.equal(el.hasAttribute('data-fm-carousel'), false, 'only removed because it was added by carousel()');
  assert.ok(el.children.every((p) => !isOn(p) && !p.hasAttribute('inert') && !p.hasAttribute('aria-hidden')));
});

test('carousel: a frame that already has data-fm-carousel in its markup keeps it', async () => {
  installEnv();
  const { carousel } = await import('../src/carousel.js');
  const el = frameOf(2);
  el.setAttribute('data-fm-carousel', 'axis');
  carousel(el).destroy();
  assert.equal(el.getAttribute('data-fm-carousel'), 'axis');
});

test('carousel: with no DOM or no element it is a harmless stub', async () => {
  const { carousel } = await import('../src/carousel.js');
  const c = carousel(null);
  assert.equal(c.count, 0);
  assert.equal(await c.next(), 0);
  c.refresh(); c.destroy();
  installEnv();
  assert.equal(carousel(undefined).count, 0);
});

test('carousel css: only visibility hides pages, and only the first page before the script is ready', async () => {
  const fs = await import('node:fs');
  const css = fs.readFileSync(new URL('../src/motion.css', import.meta.url), 'utf8');
  const block = css.slice(css.indexOf('/* ---- carousel'), css.indexOf('/* ---- route transitions'));
  assert.match(block, /:not\(\[data-fm-carousel-ready\]\) > :not\(:first-child\)/, 'no-JS shows the first page');
  assert.match(block, /\[data-fm-carousel-ready\] > :not\(\[data-fm-active\]\):not\(\[data-fm-moving\]\)/);
  assert.doesNotMatch(block, /opacity:\s*0/);
});
