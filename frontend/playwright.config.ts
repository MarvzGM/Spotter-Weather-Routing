import { defineConfig } from '@playwright/test';

/**
 * End-to-end runs (plan T9): the real Django API in fixture mode (recorded TomTom / Open-Meteo replies, no network,
 * no quota) behind the Vite preview of the production build.
 *
 * - Headed only when attached to the project's ONE Chrome (CDP_ENDPOINT, from /project-browser-launch), reusing its
 *   single tab (e2e/fixtures/cdp-test.ts); any other run is headless, so no run can open its own window.
 * - One worker, no retries: a flaky test is fixed, never retried into green. PW_TIMEOUT_SCALE=2 gives a slow machine
 *   headroom without weakening any assertion.
 * - Chromium by default; `npm run e2e:safari` runs the same specs in WebKit (`--browser=webkit`).
 */
const TIMEOUT_SCALE = Number(process.env.PW_TIMEOUT_SCALE) || 1;
const scale = (ms: number) => Math.round(ms * TIMEOUT_SCALE);
const API = 'http://127.0.0.1:8000';
const WEB = 'http://127.0.0.1:5174';

export default defineConfig({
  testDir: 'e2e',
  testMatch: /.*\.spec\.ts$/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  outputDir: 'e2e/.test-results',
  timeout: scale(60_000),
  expect: { timeout: scale(10_000) },
  use: {
    baseURL: WEB,
    headless: !process.env.CDP_ENDPOINT || !!process.env.CI || process.env.E2E_HEADLESS === '1',
    viewport: { width: 1280, height: 800 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    video: 'off',
    actionTimeout: scale(15_000),
    navigationTimeout: scale(30_000),
  },
  webServer: [
    {
      // Fixture mode; the e2e throttle rates are higher than production's 10/min plan and 60/min geocode (plan T4).
      command: 'uv run python -m django runserver 127.0.0.1:8000 --noreload',
      cwd: '../backend',
      url: `${API}/api/health`,
      env: {
        PROVIDER_MODE: 'fixture', DJANGO_SETTINGS_MODULE: 'config.settings', DJANGO_DEBUG: '1',
        THROTTLE_PLAN: '600/min', THROTTLE_GEOCODE: '6000/min',
      },
      reuseExistingServer: true,
      timeout: scale(60_000),
    },
    {
      command: 'npx vite build && npx vite preview --port 5174 --strictPort --host 127.0.0.1',
      url: WEB,
      reuseExistingServer: true,
      timeout: scale(120_000),
    },
  ],
});
