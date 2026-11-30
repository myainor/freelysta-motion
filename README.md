# @freelysta/motion

Motion for every Freelysta site, from one set of tokens: scroll reveal, staggered entrances, timelines, parallax, gestures, route transitions, Android-style screen carousels and mascot motion. A tiny JavaScript core, plain CSS, a thin React layer, and reduced-motion support built in. No runtime dependencies.

[Live demo](https://myainor.github.io/freelysta-motion/) · [Playground](https://myainor.github.io/freelysta-motion/playground.html) · Apache-2.0

## Install

```sh
npm install @freelysta/motion
```

## Use it (any site)

```js
import '@freelysta/motion/css';
import { init } from '@freelysta/motion';

init(); // once, on the client
```

```html
<h2 data-fm="up">Hello</h2>
<p data-fm="fade" data-fm-delay="120">Arrives a beat later.</p>

<ul data-fm-stagger>      <!-- children reveal one by one -->
  <li>One</li><li>Two</li><li>Three</li>
</ul>
```

Elements ease in the first time they scroll into view. Content that is already on screen when `init()` runs is never hidden, so there is no flash, and nothing is hidden at all until the JS core is running.

## Use it (React)

```jsx
import '@freelysta/motion/css';
import { MotionRoot, Reveal, Stagger, Bob } from '@freelysta/motion/react';

<MotionRoot>
  <Reveal as="h2" variant="up">Hello</Reveal>
  <Stagger step={90}>{items}</Stagger>
  <Bob><Mascot /></Bob>
</MotionRoot>
```

`MotionRoot` starts the core once and picks up elements added later (route changes included). `useReducedMotion()` is exported for your own logic.

## Variants

| `data-fm` | Effect |
| --- | --- |
| `up` (default) | Rises 18px |
| `down` | Drops in from above |
| `left`, `right` | Slides in from the side |
| `fade` | Opacity only |
| `scale` | Settles from 96% |
| `pop` | Springy; for speech bubbles and badges |
| `peek` | Rises from behind an edge; for the mascot |

Other attributes: `data-fm-delay="240"` (ms), `data-fm-stagger="90"` (step in ms, optional).

The core (`init`, reveal, stagger) is the only thing loaded by `@freelysta/motion`. Timelines, parallax, gestures, route transitions and the carousel are separate entry points, so you only ship what you use.

## Timelines

Sequence and overlap animations, then play, pause, reverse or scrub them. Built on the Web Animations API with one clock.

```js
import { timeline } from '@freelysta/motion/timeline';

const tl = timeline()
  .add('.title', { from: { y: 24, opacity: 0 }, to: { y: 0, opacity: 1 } })
  .add('.lede',  { from: { y: 18, opacity: 0 }, to: { y: 0, opacity: 1 } }, '<+120')
  .add('.chip',  { from: { scale: 0.8, opacity: 0 }, to: { scale: 1, opacity: 1 }, stagger: 70, easing: 'bounce' }, '-=300');

await tl.play();        // also tl.pause(), tl.reverse(), tl.restart(), tl.progress(0.5), tl.seek(400)
```

`from` and `to` take `x`, `y` (px), `scale`, `rotate` (deg) and any CSS property. `duration` and `easing` accept token names (`'slow'`, `'bounce'`) or raw values. Positions: nothing = after the previous step, a number = absolute ms, `'+=200'` / `'-=200'` = relative to the previous end, `'<'` / `'<+120'` = relative to the previous start. With reduced motion, `play()` jumps to the end.

## Parallax and scroll progress

```js
import { parallax } from '@freelysta/motion/parallax';
parallax();
```

```html
<div data-fm-parallax="0.2">…</div>                    <!-- lags the page; negative leads -->
<div data-fm-parallax="0.3" data-fm-parallax-axis="x">…</div>
<div data-fm-progress class="bar">…</div>              <!-- only sets --fm-progress -->
```

Elements get `--fm-py` / `--fm-px` (px) and `--fm-progress` (0 as it enters at the bottom, 1 as it leaves at the top), so you can use them in your own CSS. Only elements near the viewport are updated, once per frame. Put `data-fm-parallax` on a wrapper, not on an element that also has `data-fm`. Does nothing with reduced motion.

## Gestures

Pointer Events, so one code path for mouse, touch and pen. Every function returns an `off()`.

```js
import { swipe, drag, longPress, doubleTap, pinch, tap } from '@freelysta/motion/gestures';

swipe(carousel, ({ direction }) => go(direction), { threshold: 48 });   // left | right | up | down
const d = drag(card, { axis: 'x', snapBack: true, bounds: { left: -80, right: 80 } });  // d.reset()
longPress(button, () => menu.open(), { delay: 500 });
doubleTap(photo, () => like());
pinch(map, ({ scale }) => zoom(scale));       // two fingers, or ctrl + scroll on a trackpad
```

Or in markup, with `gestures()`: `<div data-fm-drag="x" data-fm-snap>…</div>`. Gestures are direct manipulation, so they keep working with reduced motion; only the spring-back becomes instant. `swipe`, `drag` and `pinch` set `touch-action` on the element so the browser does not scroll under your finger.

## Route transitions

```js
import { transition } from '@freelysta/motion/route';

await transition(() => navigate('/pricing'), { type: 'slide' });                    // fade | slide | rise
await transition(() => navigate(-1), { type: 'slide', direction: 'back' });
```

Uses the browser's View Transitions API when it exists, so the old and new page animate as snapshots. Elsewhere it fades the page container (`[data-fm-route-root]`, or `<body>`) out and back in. Give an element `data-fm-name="hero"` on both pages and it morphs between them. Options: `type`, `direction`, `duration`, `easing`, `container`, `native: false` to always use the fallback. With reduced motion it just runs your update.

React:

```jsx
import { useRouteTransition } from '@freelysta/motion/react';
const go = useRouteTransition();            // flushes the update synchronously, as View Transitions need
<button onClick={() => go(() => navigate('/pricing'), { type: 'slide' })}>Pricing</button>
```

## React helpers for the above

```jsx
import { Parallax, Draggable, useTimeline, useGesture, useDrag } from '@freelysta/motion/react';

<Parallax speed={0.2}>…</Parallax>
<Draggable axis="x" snapBack>…</Draggable>

const tl = useTimeline(() => timeline().add('.title', {...}), []);   // tl.current?.play()
useGesture(ref, 'swipe', ({ direction }) => go(direction));
useDrag(ref, { axis: 'x', snapBack: true });
```

`MotionRoot` also starts parallax and the `data-fm-drag` wiring (turn off with `parallax={false}` / `gestures={false}`). React DOM is needed for `useRouteTransition`; both `react` and `react-dom` are optional peers.

## Carousel (change the screen, not the phone)

Switch the page inside a frame that stays put, the way an Android app moves between screens. Made for a phone mockup whose screen changes: the bezel, notch and shadow never move, only the image inside does.

```js
import '@freelysta/motion/css';
import { carousel } from '@freelysta/motion/carousel';

const c = carousel(document.querySelector('.phone-screen'));   // its direct children are the pages
c.next();                    // forward: the new page slides in over the old one
c.prev();                    // back: the top page slides away to reveal the previous one
c.go(3);                     // direction follows the index; or go(3, { direction: 'back' })
```

```html
<div class="phone">                        <!-- the bezel: never animated -->
  <div class="phone-screen" data-fm-carousel>  <!-- the frame: give it a size and a border-radius -->
    <img src="home.webp" alt="Home" />     <!-- the pages -->
    <img src="projects.webp" alt="Projects" />
  </div>
</div>
```

| `type` | Feels like |
| --- | --- |
| `slide` (default) | Android opening and closing a screen. The new page slides in from the edge over the old one, which drifts back about 28% and dims. Back reverses it. |
| `axis` | Material "shared axis X". The old page fades out while moving 32px, then the new one fades in from the other side. |
| `fade` | Material "fade through". Fade out, then fade in and settle from 92%. |

Options: `type`, `duration` (default `'base'`), `easing` (default `'standard'`), `index` (start page), `loop` (`next()` wraps, default `true`), `onChange(index, { direction })`. `go`, `next` and `prev` take `{ direction, type, duration, easing, animate: false }` and resolve once the animation ends. A second change mid-flight snaps the first to its end, so quick taps never pile up.

Pages that are not showing get `aria-hidden` and `inert`, so a screen reader reads only the visible screen. `data-fm-carousel` on the frame is added for you, but put it in your markup too so only the first page shows before the script runs. With reduced motion the page simply changes. Call `c.refresh()` after adding or removing pages and `c.destroy()` to clean up.

React:

```jsx
import { Carousel, useCarousel } from '@freelysta/motion/react';

<Carousel index={tab} type="slide" className="phone-screen">
  <img src={home} alt="Home" />
  <img src={projects} alt="Projects" />
</Carousel>
```

`<Carousel>` switches page whenever `index` changes. To drive it yourself, `const c = useCarousel(frameRef, { type: 'axis' })` gives a ref holding the controller (`c.current?.next()`). Use `index={0}` for server rendering, since the first page is the one shown before the script runs.

## Mascot motion

Put `fm-bob` on a wrapper for a gentle idle sway and `fm-sparkle` on the little sparkle lines. Use `data-fm="pop"` for the bubble and `data-fm="peek"` for the mascot rising from behind a card. Put the loop classes on a wrapper, not on an element that also has `data-fm`.

## Reduced motion

`prefers-reduced-motion: reduce` is honoured automatically: everything is shown immediately and loops stop. To force it from your own settings UI:

```js
import { setMotion } from '@freelysta/motion';
setMotion('off');   // show everything, no animation
setMotion('auto');  // follow the visitor's OS setting
```

## Tokens

Tokens are exposed as CSS variables (`--fm-dur-*`, `--fm-ease-*`, `--fm-dist-*`, `--fm-stagger-*`), and as data:

```js
import { duration, easing } from '@freelysta/motion/tokens';
import tokens from '@freelysta/motion/tokens.json' with { type: 'json' };
```

| Group | Values |
| --- | --- |
| duration | micro 150, fast 220, base 350, reveal 700, slow 900 (ms) |
| easing | standard, out, in, bounce |
| distance | sm 8, md 18, lg 32 (px) |
| stagger | step 70ms, at most 8 steps |

## Options

`init({ root, threshold = 0.12, rootMargin = '0px 0px -6% 0px', watch = true })` returns `{ refresh, destroy }`.

## Develop

```sh
npm run build   # regenerate dist/ and docs/assets/ from src/ and tokens/
npm test
npm run check   # fails if generated files are stale
```

See [CONTRIBUTING.md](CONTRIBUTING.md).
