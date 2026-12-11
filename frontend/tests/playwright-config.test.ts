// @vitest-environment node
// playwright.config.ts: a run is headed ONLY when it attaches to the project's one Chrome (CDP_ENDPOINT); every other
// run is headless, so no e2e run can open a browser window of its own. CI and E2E_HEADLESS=1 force headless even
// with an endpoint.
import { afterEach, describe, expect, it, vi } from 'vitest';

async function headless(env: Record<string, string | undefined>): Promise<boolean | undefined> {
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v as string);
  vi.resetModules();
  const { default: config } = await import('../playwright.config');
  return config.use?.headless;
}

const NONE = { CDP_ENDPOINT: undefined, CI: undefined, E2E_HEADLESS: undefined };

describe('playwright.config headless switch', () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  it('is headless with no CDP endpoint', async () => {
    expect(await headless(NONE)).toBe(true);
  });

  it('is headed when attached to the one Chrome over CDP', async () => {
    expect(await headless({ ...NONE, CDP_ENDPOINT: 'http://127.0.0.1:9348' })).toBe(false);
  });

  it('CI or E2E_HEADLESS=1 keep it headless even with an endpoint', async () => {
    expect(await headless({ ...NONE, CDP_ENDPOINT: 'http://127.0.0.1:9348', CI: '1' })).toBe(true);
    expect(await headless({ ...NONE, CDP_ENDPOINT: 'http://127.0.0.1:9348', E2E_HEADLESS: '1' })).toBe(true);
  });
});
