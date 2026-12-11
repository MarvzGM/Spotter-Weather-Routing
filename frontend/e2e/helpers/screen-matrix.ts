/**
 * forEachScreen(body, pick?) — run one screen's tests at every width and colour mode it ships
 * (testing skill, "Every width and every mode"). Phone 390 and computer 1280, light and dark, by default:
 *
 *   forEachScreen(({ url }) => {
 *     test('lists the places', async ({ page }) => {
 *       await page.goto(url('/places'));
 *       await expect(page.getByRole('heading', { name: 'Places' })).toBeVisible();
 *     });
 *   });
 *
 *   forEachScreen(body, { widths: ['phone'] });   // only what the screen ships (its FEATURES.md entry)
 *
 * Each pair is its own describe, named like "phone 390 · dark", so a failure names its width and mode.
 * The width and the mode are set on the page itself (setViewportSize + emulateMedia), so they hold on the
 * one shared tab too — a `test.use({ viewport })` does not reach it — and both are undone after each test.
 * `url(path)` adds the sample pages' `?mode=` switch (sample-switches.ts) for a page that reads it; a page
 * that follows the device reads the emulated colour scheme instead.
 * fullstack-skill-pack:generated
 */
import { test } from '../fixtures/cdp-test.js';
import type { SampleMode } from './sample-switches.js';

export const SCREEN_WIDTHS = {
  phone: { width: 390, height: 844 },
  computer: { width: 1280, height: 800 },
} as const;

export type ScreenWidth = keyof typeof SCREEN_WIDTHS;
export type ScreenMode = Exclude<SampleMode, 'device'>;
export const SCREEN_MODES: readonly ScreenMode[] = ['light', 'dark'];

export type Screen = {
  width: ScreenWidth;
  viewport: { width: number; height: number };
  mode: ScreenMode;
  /** `path` with `?mode=<mode>` set (an existing `mode` is replaced; other parameters and the #hash are kept). */
  url: (path: string) => string;
};

export function screenUrl(path: string, mode: ScreenMode): string {
  const absolute = /^[a-z][a-z0-9+.-]*:\/\//i.test(path);
  const u = new URL(path, 'http://screen.invalid');
  u.searchParams.set('mode', mode);
  return absolute ? u.href : `${u.pathname}${u.search}${u.hash}`;
}

export function forEachScreen(
  body: (screen: Screen) => void,
  pick: { widths?: readonly ScreenWidth[]; modes?: readonly ScreenMode[] } = {},
): void {
  const widths = pick.widths ?? (Object.keys(SCREEN_WIDTHS) as ScreenWidth[]);
  for (const width of widths) {
    for (const mode of pick.modes ?? SCREEN_MODES) {
      const viewport = SCREEN_WIDTHS[width];
      test.describe(`${width} ${viewport.width} · ${mode}`, () => {
        test.beforeEach(async ({ page }) => {
          await page.setViewportSize(viewport);
          await page.emulateMedia({ colorScheme: mode });
        });
        test.afterEach(async ({ page }, testInfo) => {
          await page.emulateMedia({ colorScheme: null });
          const projectViewport = testInfo.project.use?.viewport;
          if (projectViewport) await page.setViewportSize(projectViewport);
        });
        body({ width, viewport, mode, url: (path) => screenUrl(path, mode) });
      });
    }
  }
}
