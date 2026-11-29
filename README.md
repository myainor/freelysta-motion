# @freelysta/motion

Motion for every Freelysta site, from one set of tokens: scroll reveal, staggered entrances and mascot motion. A tiny JavaScript core, plain CSS, a thin React layer, and reduced-motion support built in. No runtime dependencies.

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
