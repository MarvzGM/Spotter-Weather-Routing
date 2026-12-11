/**
 * Reuse-or-block single-tab core (Plan 20260630-030831, R1/R2).
 *
 * The harness reuses ONE browser window + ONE tab for every test under CDP_ENDPOINT
 * and may NEVER open or close a window/tab. This module is the enforcement: given a
 * CDP-connected browser it returns the one existing context+page or THROWS — it never
 * fabricates a window — neutralizes close(), hands out THE one tab (never creating a
 * new one), and arms a runtime watcher that fails the run the instant an unsanctioned
 * page actually appears (window.open / popup / a real stray newPage). cdp-test.ts wires
 * this into the Playwright `test` object.
 *
 * Checkout model: `newPage()` returns the single reused tab the FIRST time it is called
 * in a test and THROWS on a 2nd call in the same test (a 2nd tab is the bug this exists
 * to prevent). The dominant spec pattern — `browser.newContext({ storageState })` then
 * `ctx.newPage()` — therefore gets the one tab, while a stray second `newPage()` is
 * caught. The per-test checkout is reset by cdp-test.ts (at each newContext and on the
 * injected-`{ page }` path) so the next test can hand the tab out once again. Crucially
 * NEITHER path ever creates a window: handing out the existing tab spawns nothing, so
 * the watcher only ever sees a genuinely-new page.
 *
 * Pure of Playwright fixture wiring on purpose, so it is unit-reasoned in isolation
 * and ported verbatim into the fullstack-skill-pack template (Task 7).
 */
import type { Browser, BrowserContext, Page } from '@playwright/test';

/** Internal shape branded onto the reused context. */
type SingleTabBrand = {
  __singleTab?: { page: Page; handedOut: boolean };
  newPage: BrowserContext['newPage'];
  close: BrowserContext['close'];
};

/** Thrown whenever something tries to open/close a 2nd window/tab/context. */
export function singleTabError(what: string): Error {
  return new Error(
    `[single-tab] BLOCKED: ${what}.\n` +
      `WHY: under CDP_ENDPOINT the suite reuses ONE Chrome window + ONE tab forever; ` +
      `opening or closing a window causes focus theft / flaky new-window churn.\n` +
      `HOW TO FIX: use the injected \`page\` (or \`browser.newContext({ storageState })\` which ` +
      `is rewired to the SAME tab). Never call context.newPage() a 2nd time, never close the tab, ` +
      `never open a 2nd context. A genuine two-role need must be a reviewed, explicitly-named helper.`,
  );
}

/** Return the one persistent context, or THROW (never create a window). */
export function getSingleContext(browser: Browser): BrowserContext {
  const ctx = browser.contexts()[0];
  if (!ctx) {
    throw singleTabError(
      'the CDP browser exposed no existing context — the fixture must never create one ' +
        '(launch the headed Chrome via /fullstack-skill-pack:project-browser-launch first)',
    );
  }
  return ctx;
}

/**
 * Idempotently enforce single-tab on a context: bootstrap ONE page, then make
 * newPage hand out THAT page once per checkout (2nd call throws), neutralize close,
 * and fail the run if a genuinely new page slips through (e.g. window.open / popup).
 * Returns the one reused page. Does NOT change the per-test checkout flag — the
 * fixture owns reset/claim so the call is side-effect-free on repeat (worker scope).
 */
export async function enforceSingleTab(ctx: BrowserContext): Promise<Page> {
  const c = ctx as unknown as SingleTabBrand;

  if (c.__singleTab) return c.__singleTab.page;

  const page = ctx.pages()[0] ?? (await ctx.newPage()); // bootstrap exactly one tab
  const state = { page, handedOut: false };
  c.__singleTab = state;

  // Runtime watcher (Layer 2): anything that opens a REAL 2nd page fails the run.
  // Handing out the existing tab (below) creates no page, so this only ever fires on
  // a genuinely new tab/window (window.open / popup / a real newPage we did not make).
  ctx.on('page', (p) => {
    if (p !== page) {
      // Close the rogue tab so it can't steal focus, then make the run go red.
      void p.close().catch(() => {});
      throw singleTabError('an unsanctioned 2nd tab/window opened at runtime (window.open / popup / newPage)');
    }
  });

  // newPage hands out THE one tab once per checkout; a 2nd call in one test throws.
  // It never creates a tab — it returns the bootstrapped page or rejects.
  c.newPage = (async () => {
    if (!state.handedOut) {
      state.handedOut = true;
      return state.page;
    }
    throw singleTabError('context.newPage() called a 2nd time in one test');
  }) as BrowserContext['newPage'];

  // Neutralize close so the single tab is never destroyed.
  c.close = (async () => {}) as BrowserContext['close'];
  const p = page as unknown as { close: Page['close'] };
  p.close = (async () => {}) as Page['close'];

  return page;
}

/**
 * Begin a fresh per-test checkout: the single tab can be handed out once again by the
 * next `newPage()`. Called by cdp-test.ts at each `browser.newContext()` and at the
 * start of the injected-`{ page }`/`{ context }` path. No-op before enforceSingleTab.
 */
export function resetSingleTabCheckout(ctx: BrowserContext): void {
  const c = ctx as unknown as SingleTabBrand;
  if (c.__singleTab) c.__singleTab.handedOut = false;
}

/**
 * Mark the single tab as already handed out for this test — used by the injected
 * `{ page }` path, where the spec receives the page directly, so a subsequent
 * `context.newPage()` in the test body is correctly treated as an unsanctioned 2nd tab.
 */
export function claimSingleTab(ctx: BrowserContext): void {
  const c = ctx as unknown as SingleTabBrand;
  if (c.__singleTab) c.__singleTab.handedOut = true;
}
