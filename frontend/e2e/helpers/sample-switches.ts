/**
 * applySampleSwitches() — the ONE set of address switches every sample page honours
 * (skills/testing, "Sample pages share one switch helper").
 *
 * A sample page is a test-only page that mounts one feature for the e2e specs and the journey
 * explorers. Every sample page calls this once, before it mounts, so the same address works on
 * every page:
 *
 *   ?mode=dark|light|device   colour mode: sets `dark` / `light` on <html> and `data-theme`
 *                             (device, the default, follows the system's prefers-color-scheme and its
 *                             changes; `switches.mode` stays 'device' so a part can follow it too)
 *   ?fail=1                   every fetch answers 503 (the page's error state)
 *   ?fail=<text>              only fetches whose URL contains <text> answer 503
 *   ?slow=<ms>                every fetch waits <ms> first (?slow=1 means 1500 ms: the loading state)
 *
 * ?fail and ?slow patch fetch only: an XMLHttpRequest, a WebSocket or a service worker's own request
 * is not slowed or failed. A sample page whose feature calls the network another way stubs that call.
 *
 *   import { applySampleSwitches } from '<path to>/helpers/sample-switches';
 *   const switches = applySampleSwitches();
 *   createShell({ theme: switches.mode, ... });   // pass the mode on when a part takes one
 *
 * A page that needs a switch of its own reads it beside these (`switches.params.get('places')`);
 * it never re-reads mode/fail/slow itself. The plugin's sample-page check
 * (tools/sample_pages.py) reports a sample page that does not call this.
 * fullstack-skill-pack:generated
 */

export type SampleMode = 'light' | 'dark' | 'device';

export type SampleSwitches = {
  mode: SampleMode;
  /** null = no failures; '' = every fetch fails; text = fetches whose URL contains it fail. */
  fail: string | null;
  /** Delay in ms added before every fetch (0 = none). */
  slow: number;
  params: URLSearchParams;
};

export const SAMPLE_SWITCH_KEYS = ['mode', 'fail', 'slow'] as const;
const SLOW_DEFAULT_MS = 1500;

export function readSampleSwitches(search: string = globalThis.location?.search ?? ''): SampleSwitches {
  const params = new URLSearchParams(search);
  const m = params.get('mode');
  const mode: SampleMode = m === 'dark' || m === 'light' ? m : 'device';
  const f = params.get('fail');
  const fail = f === null || f === '0' ? null : f === '1' || f === 'true' ? '' : f;
  const s = Number(params.get('slow') ?? 0);
  const slow = !Number.isFinite(s) || s <= 0 ? 0 : s === 1 ? SLOW_DEFAULT_MS : s;
  return { mode, fail, slow, params };
}

type Target = { fetch: typeof fetch };

export function applySampleSwitches(
  opts: { search?: string; root?: HTMLElement; target?: Target } = {},
): SampleSwitches {
  const switches = readSampleSwitches(opts.search);
  const root = opts.root ?? globalThis.document?.documentElement;
  if (root) {
    const paint = (dark: boolean) => {
      root.classList.toggle('dark', dark);
      root.classList.toggle('light', !dark);
      root.dataset.theme = dark ? 'dark' : 'light';
    };
    if (switches.mode === 'device') {
      const query = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
      paint(Boolean(query?.matches));
      query?.addEventListener?.('change', (e) => paint(e.matches));
    } else {
      paint(switches.mode === 'dark');
    }
  }
  const target = opts.target ?? (globalThis as unknown as Target);
  if ((switches.fail !== null || switches.slow > 0) && typeof target.fetch === 'function') {
    const real = target.fetch.bind(target);
    target.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (switches.slow > 0) await new Promise((r) => setTimeout(r, switches.slow));
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (switches.fail !== null && (switches.fail === '' || url.includes(switches.fail))) {
        return new Response(JSON.stringify({ error: 'sample page ?fail switch' }), {
          status: 503,
          headers: { 'content-type': 'application/json' },
        });
      }
      return real(input, init);
    }) as typeof fetch;
  }
  return switches;
}
