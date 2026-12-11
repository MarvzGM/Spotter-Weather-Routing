/**
 * CDP single-tab test fixture (Plan 20260630-030831, R1/R2).
 *
 * No CDP_ENDPOINT  -> re-exports plain @playwright/test `test` (CI / normal launch; unchanged).
 * CDP_ENDPOINT set -> attaches to a persistent headed Chrome (start it with
 *   /fullstack-skill-pack:project-browser-launch) and REUSES ONE window + ONE tab — forever.
 *
 * Reuse-or-block (not translate-then-watch): every fixture path routes through the
 * `single-tab.ts` core. `browser.newContext()` returns the ONE existing context or THROWS
 * (it NEVER fabricates a window); `context.newPage()` returns the one tab and a 2nd call
 * throws; `close()` is neutralized; an event watcher fails the run the instant an
 * unsanctioned 2nd page/window appears. There is NO escape hatch and NO fallback that can
 * open a window — a genuine simultaneous-two-role need must be a reviewed, named helper.
 *
 * This thin wrapper keeps only the Playwright-specific concerns: storageState re-auth on
 * the reused tab (`resetAndAuth`), relative-URL resolution against the project baseURL
 * (`withBaseURL`), and viewport application (the C7 bug). The window-lifecycle invariants
 * live in `single-tab.ts` so they can be unit-reasoned and ported into the plugin template.
 *
 * Import `{ test }` from this file; keep `{ expect }` from '@playwright/test'.
 */
import {
  test as base,
  chromium,
  expect,
  type Browser,
  type BrowserContext,
  type Page,
} from '@playwright/test';
import { readFileSync } from 'node:fs';
import { getSingleContext, enforceSingleTab, resetSingleTabCheckout, claimSingleTab } from './single-tab.js';

const CDP = process.env.CDP_ENDPOINT;

type StorageState = {
  cookies?: Parameters<BrowserContext['addCookies']>[0];
  origins?: { origin: string; localStorage: { name: string; value: string }[] }[];
};

function loadStorageState(ss: unknown): StorageState | null {
  if (!ss) return null;
  // `test.use({ storageState })` may pass an already-parsed object, not just a path.
  if (typeof ss === 'object') return ss as StorageState;
  if (typeof ss !== 'string') return null;
  try {
    return JSON.parse(readFileSync(ss, 'utf8')) as StorageState;
  } catch {
    return null;
  }
}

// Reset the reused context/tab to a clean per-test state, then re-apply role auth.
// `baseURL` is the app origin. Under single-tab CDP the tab persists across tests, so app
// localStorage/sessionStorage written on the app origin (e.g. the booking autosave draft
// `spx-booking-draft-v1`, which re-hydrates `preferredDay` on mount) LEAKS into later specs.
// A plain-Playwright CI run gets a fresh context per test and never sees this — so we must
// reproduce that clean slate. Storage is per-origin, so a `localStorage.clear()` on
// `about:blank` (an opaque origin) does NOT clear the app origin; the wipe must run ON each
// real origin. (This leak timed out the first `{ page }` spec run after a booking spec left a
// `preferredDay` draft on the tab: mount auto-fetched availability before the spec's
// waitForResponse listener, so its `fill(tomorrow)` was a no-op and the wait hung 60s.)
async function resetAndAuth(
  context: BrowserContext,
  page: Page,
  ss: StorageState | null,
  baseURL?: string,
) {
  // Clear any route interceptions a prior test left on the reused tab. Under single-tab
  // CDP the page/context persist across tests, so a leaked `page.route()` (e.g. a spec
  // mocking GET /settings to flip a capability) would poison later tests on the same tab.
  // Plain-Playwright CI gets a fresh context per test, so this is a single-tab-only
  // concern. Guarded for older Playwright that predates unrouteAll (added 1.41).
  if (typeof (page as { unrouteAll?: unknown }).unrouteAll === 'function') {
    await page.unrouteAll({ behavior: 'ignoreErrors' }).catch(() => {});
  }
  if (typeof (context as { unrouteAll?: unknown }).unrouteAll === 'function') {
    await context.unrouteAll({ behavior: 'ignoreErrors' }).catch(() => {});
  }
  await context.clearCookies().catch(() => {});
  if (ss?.cookies?.length) await context.addCookies(ss.cookies).catch(() => {});

  // Wipe (and re-seed auth on) every real origin: the app origin plus any storageState
  // origins. Running the wipe ON each origin is what clears the app's leaked localStorage —
  // clearing on about:blank cannot reach it.
  const authByOrigin = new Map((ss?.origins ?? []).map((o) => [o.origin, o.localStorage]));
  const origins = new Set(authByOrigin.keys());
  if (baseURL) {
    try {
      origins.add(new URL(baseURL).origin);
    } catch {
      /* invalid baseURL — skip */
    }
  }
  for (const origin of origins) {
    await page.goto(origin).catch(() => {});
    await page
      .evaluate((entries) => {
        try {
          localStorage.clear();
          sessionStorage.clear();
          for (const e of entries) localStorage.setItem(e.name, e.value);
        } catch {
          /* origin may deny storage */
        }
      }, authByOrigin.get(origin) ?? [])
      .catch(() => {});
  }

  // Boot the tab on the app origin AFTER auth localStorage is applied, so the SPA renders
  // AUTHED. Specs that click in-app without their own goto (e.g. the m9-pwd-senior-intake
  // sidebar nav) rely on this fixture contract; ending on about:blank left no app UI and
  // timed out those clicks, and merely ending on the pre-auth load (the old behavior) left
  // the SPA on /login because the auth keys were written after that load. A fresh navigation
  // here boots the SPA with the session already in localStorage. Specs that DO goto elsewhere
  // simply navigate away from this authed root.
  if (baseURL) {
    try {
      await page.goto(new URL(baseURL).origin).catch(() => {});
    } catch {
      /* invalid baseURL — leave the tab where the reset loop left it */
    }
  }
}

// A reused CDP context does NOT carry Playwright's per-project `baseURL`, so a
// relative `page.goto('/book')` fails with "Cannot navigate to invalid URL".
// Re-apply baseURL the same way Playwright does internally: resolve any
// scheme-less URL against baseURL, pass schemed URLs (http:, about:, data:) through.
// Idempotent: only wraps `goto` once per page (the reused tab outlives many tests).
function withBaseURL(page: Page, baseURL?: string) {
  if (!baseURL) return;
  const p = page as unknown as { __baseURLWrapped?: boolean; goto: Page['goto'] };
  if (p.__baseURLWrapped) return;
  p.__baseURLWrapped = true;
  const orig = page.goto.bind(page);
  p.goto = ((url: string, opts?: Parameters<Page['goto']>[1]) =>
    orig(/^[a-z][a-z0-9+.-]*:/i.test(url) ? url : new URL(url, baseURL).href, opts)) as Page['goto'];
}

const cdpTest = base.extend<object, { _cdpBrowser: Browser }>({
  // Worker-scoped raw connection to the persistent Chrome.
  _cdpBrowser: [
    async ({}, use) => {
      // CDP_SLOWMO (ms) paces every action so a human can watch a headed run; 0/off by default.
      const slowMo = Number(process.env.CDP_SLOWMO) || 0;
      const b = await chromium.connectOverCDP(CDP as string, slowMo ? { slowMo } : {});
      await use(b);
      // Drops only our CDP connection; does NOT kill the persistent Chrome process.
      await b.close().catch(() => {});
    },
    { scope: 'worker' },
  ],

  // Hand specs a browser whose newContext ALWAYS reuses the one tab (reuse-or-block).
  // Worker-scoped: installs the newContext patch ONCE. There is no per-test checkout
  // state and no fallback — getSingleContext throws if the persistent context is absent
  // rather than opening a window.
  browser: [
    async ({ _cdpBrowser }, use, workerInfo) => {
      const real = _cdpBrowser;
      const baseURL = workerInfo.project.use?.baseURL;
      const projVp = workerInfo.project.use?.viewport;
      const origNewContext = real.newContext.bind(real);

      (real as unknown as { newContext: Browser['newContext'] }).newContext = (async (
        opts: Parameters<Browser['newContext']>[0] = {},
      ) => {
        const ctx = getSingleContext(real); // throw if missing — NEVER create a window
        const page = await enforceSingleTab(ctx); // one tab; close neutralized; watcher armed
        resetSingleTabCheckout(ctx); // begin this test's checkout: the next newPage() hands out the tab once
        await resetAndAuth(ctx, page, loadStorageState((opts as { storageState?: unknown }).storageState), baseURL);
        withBaseURL(page, baseURL);
        const vp =
          (opts as { viewport?: { width: number; height: number } | null }).viewport ?? projVp;
        if (vp) await page.setViewportSize(vp);
        return ctx;
      }) as Browser['newContext'];

      await use(real);

      // Restore the original at worker teardown.
      (real as unknown as { newContext: Browser['newContext'] }).newContext = origNewContext;
    },
    { scope: 'worker' },
  ],

  // Injected-{ page }/{ context } specs: the one reused context. Reset the checkout so a
  // spec that calls context.newPage() itself gets the tab once (2nd call throws).
  context: async ({ browser }, use) => {
    const ctx = getSingleContext(browser);
    await enforceSingleTab(ctx);
    resetSingleTabCheckout(ctx);
    await use(ctx);
    // Never close the persistent context.
  },

  // Injected-{ page } specs: the one reused tab, re-authed from the storageState option.
  // Depends on the `storageState` option fixture so a spec's `test.use({ storageState })`
  // (or project-level storageState) is RE-APPLIED to the reused tab. Claim the checkout:
  // the spec holds the page directly, so a later context.newPage() is an unsanctioned 2nd tab.
  page: async ({ context, storageState }, use, testInfo) => {
    const page = await enforceSingleTab(context);
    claimSingleTab(context);
    await resetAndAuth(context, page, loadStorageState(storageState), testInfo.project.use?.baseURL);
    withBaseURL(page, testInfo.project.use?.baseURL);
    const vp = testInfo.project.use?.viewport;
    if (vp) await page.setViewportSize(vp);
    await use(page);
    // Never close the single tab.
  },
});

export const test = CDP ? cdpTest : base;
export { expect };
