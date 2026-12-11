/**
 * Single-tab invariants (Plan 20260630-030831, R1/R2) — HARNESS integration test.
 *
 * This is NOT a UI E2E spec: it exercises the reuse-or-block fixture itself
 * (context/page object behavior), so it is a fixture self-test under frontend/e2e/integration/,
 * not a UI spec under frontend/e2e/specs/ (the integration-vs-E2E split the
 * evidence-spec-coverage gate enforces). testMatch is extended to run it.
 *
 * Proves: ONE context + ONE tab, a 2nd page throws, close() is a no-op, a 2nd
 * newContext reuses the same context, and newContext({ viewport }) is honored on
 * the reused tab (the C7 bug). Also proves the reuse-or-block teaching error on a
 * 2nd context.newPage() and that two sequential newContext checkouts never trip the
 * runtime watcher (these two moved here from cdp-single-tab-watcher.spec.ts — they
 * exercise the FIXTURE, not a UI flow, so they belong in integration, not specs).
 *
 * Runs only under CDP_ENDPOINT (single-tab mode); in plain/CI mode the fixture is the
 * base test and the whole file skips. That one `!CDP` skip line is an environment guard, not
 * a skipped test — /plugin-check counts it separately in this stamped file
 * (fullstack-skill-pack:generated). HEADED, single-window — run foreground, user-initiated:
 *   CDP_ENDPOINT=http://localhost:9348 PW_TIMEOUT_SCALE=2 \
 *     npx playwright test frontend/e2e/integration/single-tab-invariants.spec.ts --headed --reporter=line
 */
import { test } from '../fixtures/cdp-test.js';
import { expect, type BrowserContext } from '@playwright/test';

const CDP = !!process.env.CDP_ENDPOINT;
// One file-level guard, before any test: outside single-tab mode every test here is skipped
// before its fixtures run, so no browser is launched (a per-test skip inside the body came
// too late — the fixtures had already launched one).
test.skip(!CDP, 'single-tab invariants only apply under CDP_ENDPOINT');
// An empty signed-out state: these tests check the tab and context, not a login, so they
// need no project auth file.
const NO_AUTH = { cookies: [], origins: [] };

test('reuses ONE context + ONE tab; a 2nd page throws; close is a no-op', async ({ page, browser }) => {

  // one context, one page
  expect(browser.contexts().length).toBe(1);
  const ctx = browser.contexts()[0];
  expect(ctx.pages().length).toBe(1);
  expect(ctx.pages()[0]).toBe(page);

  // a 2nd page on the reused context must THROW (not silently open a tab)
  await expect(ctx.newPage()).rejects.toThrow(/single-tab/i);

  // close() must be neutralized — the tab survives
  await ctx.close();
  await page.close();
  expect(ctx.pages().length).toBe(1);

  // a 2nd newContext must REUSE the same context (never a new window)
  const ctx2 = await browser.newContext({ storageState: NO_AUTH });
  expect(ctx2).toBe(ctx);
});

test('newContext({ storageState }) re-auths the SAME tab and honors viewport', async ({ browser }) => {
  const ctx = await browser.newContext({
    storageState: NO_AUTH,
    viewport: { width: 640, height: 360 },
  });
  const page = await ctx.newPage(); // returns the one tab
  expect(ctx.pages()[0]).toBe(page);
  const vp = page.viewportSize();
  expect(vp).toEqual({ width: 640, height: 360 }); // viewport applied (was the C7 bug)
});

// Moved from cdp-single-tab-watcher.spec.ts (was the NEGATIVE test). The injected `{ page }`
// path claims the checkout, so a subsequent context.newPage() is an unsanctioned 2nd tab and
// must throw the teaching error (WHAT / WHY / HOW TO FIX) from single-tab.ts:singleTabError.
test('a 2nd context.newPage() on the injected-page path throws the teaching error', async ({
  page,
  context,
}) => {
  await page.goto('about:blank'); // use the sanctioned single tab (already handed out by the fixture)

  let error: Error | undefined;
  try {
    await context.newPage(); // unsanctioned extra tab — the bug class the fixture guards
  } catch (e) {
    error = e as Error;
  }

  expect(
    error,
    'a 2nd page on the reused context should throw the single-tab error',
  ).toBeTruthy();
  const msg = error!.message;
  // WHAT — names the block + the specific cause (2nd newPage in one test).
  expect(msg).toMatch(/\[single-tab\] BLOCKED/);
  expect(msg).toMatch(/newPage\(\) called a 2nd time/);
  // WHY — the focus-theft / new-window-churn rationale.
  expect(msg).toMatch(/WHY:/);
  // HOW TO FIX — use the injected page (or the rewired newContext path).
  expect(msg).toMatch(/HOW TO FIX:/);
  expect(msg).toMatch(/injected `page`/);
  expect(msg).toMatch(/newContext/);
});

// Moved from cdp-single-tab-watcher.spec.ts (was the EDGE test), reframed for reuse-or-block.
// Under the rewritten fixture there is NO sanctioned 2nd-window path: a 2nd browser.newContext()
// RETURNS THE SAME context (never a new window) and the per-test checkout reset lets newPage hand
// the one tab out again. The runtime watcher must NOT fire, because no genuinely-new page is created.
test('two sequential newContext checkouts reuse the one tab without tripping the watcher', async ({
  browser,
}) => {
  // First checkout — newContext returns the one persistent context; newPage hands out its single tab.
  const ctx1 = await browser.newContext();
  const page1 = ctx1.pages()[0] ?? (await ctx1.newPage());
  await page1.goto('about:blank');

  // Second checkout — sequential (not simultaneous): reuse-or-block returns the SAME context and
  // resets the checkout so newPage hands out the same tab once more.
  let error: Error | undefined;
  let ctx2: BrowserContext | undefined;
  try {
    ctx2 = await browser.newContext();
    const page2 = await ctx2.newPage();
    await page2.goto('about:blank');
  } catch (e) {
    error = e as Error;
  }

  expect(error, 'sequential newContext checkouts must not trip the single-tab watcher').toBeFalsy();
  expect(ctx2).toBe(ctx1); // reused — never a genuine new window
  await ctx2?.close().catch(() => {}); // close is neutralized; the tab survives
});
