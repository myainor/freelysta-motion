# Contributing

Thanks for helping. A few ground rules keep the package small and calm.

- **Tokens are the source of truth.** Durations, easings and distances live in `tokens/motion.json`. Don't hard-code them in CSS.
- **Edit `src/`, never `dist/` or `docs/assets/`.** Run `npm run build` to regenerate, and commit the result. CI runs `npm run check` and fails if generated files are stale.
- **Nothing may be hidden without JS.** Any rule that sets `opacity: 0` must sit behind `.fm-js`. A test enforces this.
- **Reduced motion is not optional.** Every new variant or loop needs a rule in both reduced-motion blocks (the media query and `data-fm-motion="off"`).
- **Every module needs tests.** `test/modules.test.mjs` uses a tiny fake DOM (`test/helpers.mjs`). New behaviour gets a test, and reduced motion gets its own test.
- **No dependencies.** The core is plain JavaScript; React stays an optional peer.
- **Run `npm test` before opening a PR.**
