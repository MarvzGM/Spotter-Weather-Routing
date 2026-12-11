/**
 * consoleSweep(page, { slug }) — the console + network sweep of ONE spec run
 * (e2e-orchestration skill, "Console sweep"). Sibling of shot()/clipShot().
 *
 * Call it at the START of a test, then `await sweep.flush()` at the end (or in afterEach):
 *
 *   const sweep = consoleSweep(page, { slug: 'checkout' });
 *   ... walk the feature ...
 *   await sweep.flush();
 *
 * It listens DURING the run (a finished spec's console can no longer be read) and appends ONE
 * `console_sweep` row to e2e/.shots/manifest.json — the evidence the
 * evidence-console-hygiene gate reads for a spec run. `clean` is true only when no console
 * warning/error, page error or HTTP >= 400 response was seen. Emails and long digit runs in a
 * warning are redacted before they reach the row.
 *
 * Paths are relative to the project root (where `npm run e2e` runs); E2E_SHOTS_DIR overrides.
 * fullstack-skill-pack:generated
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { Page } from '@playwright/test';

type Warning = { type: string; text?: string; url?: string; status?: number };
type Row = Record<string, unknown>;

const SHOTS_DIR = resolve(process.env.E2E_SHOTS_DIR || 'e2e/.shots');
const MANIFEST = join(SHOTS_DIR, 'manifest.json');

function redact(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
    .replace(/\d{7,}/g, '[number]');
}

// Append one row, keeping the manifest's shape: a list, or an object holding `rows`/`shots`.
function appendRow(row: Row): void {
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  } catch {
    data = [];
  }
  if (Array.isArray(data)) {
    data.push(row);
  } else if (data && typeof data === 'object') {
    const obj = data as { rows?: Row[]; shots?: Row[] };
    const key = Array.isArray(obj.shots) && !Array.isArray(obj.rows) ? 'shots' : 'rows';
    obj[key] = [...(obj[key] ?? []), row];
  } else {
    data = [row];
  }
  mkdirSync(dirname(MANIFEST), { recursive: true });
  const tmp = `${MANIFEST}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n');
  renameSync(tmp, MANIFEST); // whole-file replace: a crash never leaves half a manifest
}

export function consoleSweep(page: Page, meta: { slug: string }) {
  const warnings: Warning[] = [];
  page.on('console', (m) => {
    if (m.type() === 'warning' || m.type() === 'error') {
      warnings.push({ type: m.type(), text: redact(m.text()), url: m.location()?.url });
    }
  });
  page.on('pageerror', (e) => warnings.push({ type: 'pageerror', text: redact(String(e)) }));
  page.on('response', (r) => {
    if (r.status() >= 400) warnings.push({ type: 'http', url: r.url(), status: r.status() });
  });

  let flushed = false;
  return {
    warnings,
    async flush(): Promise<void> {
      if (flushed) return;
      flushed = true;
      const ts = new Date().toISOString();
      appendRow({
        slug: meta.slug,
        kind: 'console_sweep',
        clean: warnings.length === 0,
        ts,
        run_at: ts,
        run_session_id: process.env.CLAUDE_CODE_SESSION_ID ?? process.env.CLAUDE_SESSION_ID ?? '',
        warnings,
        captured_during: 'run',
      });
    },
  };
}
