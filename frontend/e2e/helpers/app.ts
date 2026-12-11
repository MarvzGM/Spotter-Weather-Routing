// Shared e2e helpers (plan T9): the screen matrix (phone 390 + computer 1280, light + dark), trip links, a console
// sweep that fails any test whose page logged an error or a failed request, and a way to rewrite the real plan reply
// (fixture mode) for the cases the recorded fixture cannot produce (2 routes, No Travel everywhere, drive timing).
import { basename } from 'node:path';
import type { BrowserContext, CDPSession, Disposable, Page, Route as PwRoute } from '@playwright/test';
import { test as base, expect } from '../fixtures/cdp-test.js';
import { consoleSweep } from './console-sweep';

export const WIDTHS = { phone: { width: 390, height: 844 }, computer: { width: 1280, height: 800 } } as const;
export type Width = keyof typeof WIDTHS;
export type Mode = 'light' | 'dark';

export const CHICAGO = { label: 'Chicago, IL', lat: 41.88323, lon: -87.6324 };
export const DENVER = { label: 'Denver, CO', lat: 39.73915, lon: -104.9847 };
export const HONOLULU = { label: 'Honolulu, HI', lat: 21.30694, lon: -157.85834 };

type Place = { label: string; lat: number; lon: number };

/** "YYYY-MM-DDTHH:MMZ", hours from now, on a whole minute. */
export function isoIn(hours: number, from = Date.now()): string {
  return new Date(Math.floor((from + hours * 3_600_000) / 60_000) * 60_000).toISOString().slice(0, 16) + 'Z';
}

/** The query string of a trip link, the same keys the app writes (encodeQuery). */
export function tripQuery(o: { from?: Place; to?: Place; leave?: string; load?: number | string; interval?: number | string; hos?: boolean; mode?: Mode } = {}): string {
  const from = o.from ?? CHICAGO, to = o.to ?? DENVER;
  const q = new URLSearchParams({
    from: from.label, from_lat: String(from.lat), from_lon: String(from.lon),
    to: to.label, to_lat: String(to.lat), to_lon: String(to.lon),
    leave: o.leave ?? isoIn(1), load_lb: String(o.load ?? 38000), interval_mi: String(o.interval ?? 25), hos: o.hos ? '1' : '0',
  });
  if (o.mode) q.set('mode', o.mode);
  return q.toString();
}

/** Errors the page logged and requests that failed during a test (an aborted tile fetch on navigation is not one). */
type Sweep = {
  problems: string[];
  /** A negative test names the failures it causes on purpose (Chrome logs every 4xx/5xx reply as a console error). */
  expect: (pattern: RegExp) => void;
};

/** The feature slug (.claude/FEATURES.md) each spec file walks, for its console_sweep manifest row. */
const SLUG_BY_SPEC: Record<string, string> = { 'trip.spec.ts': 'route-map-ui', 'drive.spec.ts': 'route-map-ui', 'smoothness.spec.ts': 'corridor-heatmap' };

/**
 * Headed runs reuse ONE tab (fixtures/cdp-test), so whatever a test changes on its page or context would leak into
 * the next test. This fixture records each change as the test makes it and undoes it after: page listeners, init
 * scripts, routes, a pinned clock (measured 2026-12-11: without the reset the next test still read the year 2001;
 * setSystemTime(now) + resume() made time and timers real again), permissions, geolocation, offline, colour scheme
 * and a CDP session's CPU throttle. Headless runs get a fresh context per test, where the undo is harmless.
 */
async function undoTabChanges({ page, context }: { page: Page; context: BrowserContext }, use: () => Promise<void>) {
  const listeners: [string, (...a: unknown[]) => void][] = [];
  const scripts: Disposable[] = [];
  const sessions: CDPSession[] = [];
  let clockPinned = false;
  const orig = { on: page.on, addInitScript: page.addInitScript, newCDPSession: context.newCDPSession,
    setFixedTime: page.clock.setFixedTime, setSystemTime: page.clock.setSystemTime, install: page.clock.install };
  type Listen = (event: string, fn: (...a: unknown[]) => void) => Page;
  page.on = ((event: string, fn: (...a: unknown[]) => void) => {
    listeners.push([event, fn]);
    return (orig.on as unknown as Listen).call(page, event, fn);
  }) as Page['on'];
  page.addInitScript = (async (...args: Parameters<Page['addInitScript']>) => {
    const d = await orig.addInitScript.apply(page, args);
    scripts.push(d);
    return d;
  }) as Page['addInitScript'];
  context.newCDPSession = (async (...args: Parameters<BrowserContext['newCDPSession']>) => {
    const s = await orig.newCDPSession.apply(context, args);
    sessions.push(s);
    return s;
  }) as BrowserContext['newCDPSession'];
  for (const k of ['setFixedTime', 'setSystemTime', 'install'] as const) {
    const fn = orig[k] as (...a: unknown[]) => Promise<void>;
    (page.clock as unknown as Record<string, unknown>)[k] = (...a: unknown[]) => { clockPinned = true; return fn.apply(page.clock, a); };
  }

  await use();

  Object.assign(page, { on: orig.on, addInitScript: orig.addInitScript });
  Object.assign(page.clock, { setFixedTime: orig.setFixedTime, setSystemTime: orig.setSystemTime, install: orig.install });
  context.newCDPSession = orig.newCDPSession;
  const off = page.off as unknown as (event: string, fn: (...a: unknown[]) => void) => Page;
  for (const [event, fn] of listeners) off.call(page, event, fn);
  for (const s of scripts) await s.dispose().catch(() => {});
  for (const s of sessions) {
    await s.send('Emulation.setCPUThrottlingRate', { rate: 1 }).catch(() => {});
    await s.detach().catch(() => {});
  }
  if (clockPinned) {
    await page.clock.setSystemTime(Date.now()).catch(() => {});
    await page.clock.resume().catch(() => {});
  }
  await page.unrouteAll({ behavior: 'ignoreErrors' }).catch(() => {});
  await context.clearPermissions().catch(() => {});
  await context.setGeolocation(null).catch(() => {});
  await context.setOffline(false).catch(() => {});
  await page.emulateMedia({ colorScheme: null }).catch(() => {});
}

export const test = base.extend<{ tabReset: void; sweep: Sweep }>({
  tabReset: [async ({ page, context }, use) => undoTabChanges({ page, context }, use), { auto: true }],
  // Depends on tabReset so its listeners are recorded (and removed) by it; its own check runs before the undo.
  sweep: [async ({ page, tabReset: _ }, use, testInfo) => {
    // The plugin's recorder writes one console_sweep row per test to e2e/.shots/manifest.json (evidence);
    // the checks below fail the test on any error it did not declare.
    const record = consoleSweep(page, { slug: SLUG_BY_SPEC[basename(testInfo.file)] ?? 'route-map-ui' });
    const allowed: RegExp[] = [];
    const sweep: Sweep = { problems: [], expect: (p) => { allowed.push(p); } };
    page.on('console', (m) => { if (m.type() === 'error') sweep.problems.push(`console: ${m.text()}`); });
    page.on('pageerror', (e) => sweep.problems.push(`pageerror: ${e.message}`));
    page.on('requestfailed', (r) => {
      const why = r.failure()?.errorText ?? '';
      if (!/ERR_ABORTED|NS_BINDING_ABORTED|cancelled/i.test(why)) sweep.problems.push(`requestfailed: ${r.url()} ${why}`);
    });
    await use(sweep);
    await record.flush();
    const unexpected = sweep.problems.filter((p) => !allowed.some((a) => a.test(p)));
    expect(unexpected, 'console sweep: errors and failed requests').toEqual([]);
  }, { auto: true }],
});
export { expect };

/** Run `body` once per width × mode the planner ships; each pair is its own describe named like "phone 390 · dark". */
export function forEachScreen(body: (s: { width: Width; mode: Mode }) => void, pick: { widths?: Width[]; modes?: Mode[] } = {}) {
  for (const width of pick.widths ?? (['phone', 'computer'] as Width[])) {
    for (const mode of pick.modes ?? (['light', 'dark'] as Mode[])) {
      test.describe(`${width} ${WIDTHS[width].width} · ${mode}`, () => {
        test.beforeEach(async ({ page }) => {
          await page.setViewportSize(WIDTHS[width]);
          await page.emulateMedia({ colorScheme: mode });
        });
        body({ width, mode });
      });
    }
  }
}

/** Open the planner on a trip link; it plans at once and shows the answer card. */
export async function openPlanned(page: Page, query: string, path = '/') {
  await page.goto(`${path}?${query}`);
  await expect(page.getByRole('region', { name: 'Answer' })).toBeVisible();
}

export type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Let the real POST /api/trips answer, then hand its JSON to `edit` before the page sees it. */
export async function rewritePlan(page: Page, edit: (reply: Json) => Json | void) {
  await page.route('**/api/trips', async (route: PwRoute) => {
    const res = await route.fetch();
    if (res.status() !== 200) return route.fulfill({ response: res });
    const reply = (await res.json()) as Json;
    const next = edit(reply) ?? reply;
    await route.fulfill({ response: res, json: next });
  });
}
