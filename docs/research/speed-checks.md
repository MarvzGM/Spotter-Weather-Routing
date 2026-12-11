# Speed checks — sources (2026-12-11)

The owner approved (chat, 2026-12-11) carrying the Pave the Way project's smooth-motion lessons into the
heatmap slider (T8), GPS drive mode (T8b) and the final test pass (T9). This note records where each rule
and each tool name comes from, so the plan's wording can be checked against a source outside the plan.

## Motion rules — from `~/.claude/learnings-smooth-scroll.md` (Pave the Way, 2026-12-02 to 12-05)

- One `requestAnimationFrame` loop per frame; input handlers only set a flag (learnings §2H).
- Read every position first, then write; write a value only when it changed; reuse nodes, never rebuild per
  frame (§2H).
- Animate only `transform` and `opacity`; `clip-path`, `filter` and SVG attribute changes repaint everything
  under them each frame (§3 rule 6).
- A big drawing that changes often gets its own layer (§3 rule 5). Here that is the heatmap canvas source.
- Measure before fixing: dropped frames with the CPU slowed 4×, then switch effects off one at a time to find
  the culprit (§3 rule 1).
- Test the real gesture and real screens: slow drags and fast flicks, short phone screens, Safari (§3 rules 7–8;
  Pave the Way's `docs/learnings/2026-12-05-home-scroll-and-safari.md`).

## Tool names — checked against the installed tools

- `Emulation.setCPUThrottlingRate` is a Chrome DevTools Protocol method. Playwright's bundled protocol types
  declare it (`node_modules/playwright-core/types/protocol.d.ts`: `"Emulation.setCPUThrottlingRate":
  Emulation.setCPUThrottlingRateParameters`). It works only in Chromium, which is why the WebKit pass checks
  layout and behaviour, not frame timing.
- WebKit (Safari's engine) runs through Playwright as `npx playwright test --browser=webkit` (Pave the Way:
  `npm run e2e:safari`).

## Not copied from Pave the Way

- Its single `vendor` chunk (`manualChunks` in `frontend/vite.config.ts` returns `'vendor'` for every
  `node_modules` file). Here MapLibre GL alone would break AC14's 500 KB per-chunk limit, so the map code
  stays in its own lazily loaded chunk.
