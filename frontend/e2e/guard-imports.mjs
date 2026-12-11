#!/usr/bin/env node
/**
 * CDP single-tab import guard (Plan 2026-06-29-single-tab-headed-playwright).
 *
 * Every Playwright spec MUST import `test` from the CDP fixture (`fixtures/cdp-test`),
 * never directly from `@playwright/test` — a raw `test` import ignores CDP_ENDPOINT
 * and launches its own browser window (focus theft / new tabs). `expect` and types
 * may still come from '@playwright/test'.
 *
 * It scans every *.spec.* file under this folder (frontend/e2e/), at any depth — the same set
 * the evidence-single-tab-guard gate checks. Offenders are named by their path relative to
 * this folder.
 *
 * Two modes:
 *   WARN-only (default): lists ALL offenders, exit 0.
 *   --block (or GUARD_CDP_BLOCK=1): RATCHET — fails (exit 1) only on offenders NOT in
 *     cdp-guard-baseline.json (`{"tolerated": ["specs/a.spec.ts", ...]}`). The baseline is this
 *     project's ONE escape: list a spec that must stay on the launch path (e.g. a test that
 *     needs two browsers at once) or a pre-existing backlog to drain. When the baseline is
 *     empty or absent, --block enforces unconditionally.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { basename, dirname, join, relative, sep } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const specsDir = process.env.GUARD_CDP_SPECS_DIR || here;
const BLOCK = process.argv.includes('--block') || process.env.GUARD_CDP_BLOCK === '1';
const SPEC = /\.spec\.[cm]?[jt]sx?$/;

// Ratchet baseline — offenders this project tolerates under --block.
function loadBaseline() {
  const path = process.env.GUARD_CDP_BASELINE || join(here, 'cdp-guard-baseline.json');
  try {
    const data = JSON.parse(readFileSync(path, 'utf8'));
    return new Set(data.tolerated || []);
  } catch {
    return new Set(); // no baseline => --block enforces unconditionally
  }
}

// Every spec under `dir`, at any depth (node_modules and dot-folders skipped).
function walk(dir) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((e) => {
    if (e.name === 'node_modules' || e.name.startsWith('.')) return [];
    const p = join(dir, e.name);
    if (e.isDirectory()) return walk(p);
    return SPEC.test(e.name) ? [p] : [];
  });
}

const RAW_TEST_IMPORT =
  /import\s*\{[^}]*\btest\b[^}]*\}\s*from\s*['"]@playwright\/test['"]/;

const specs = walk(specsDir);
if (!specs.length) {
  console.log(`[cdp-guard] no specs under ${specsDir} — nothing to check`);
  process.exit(0);
}

const rel = (p) => relative(specsDir, p).split(sep).join('/');
const offenders = specs.filter((p) => RAW_TEST_IMPORT.test(readFileSync(p, 'utf8'))).map(rel);

const FIX_HINT =
  "\n  Fix: import { test } from '<path to>/fixtures/cdp-test.js';" +
  "  // keep { expect } from '@playwright/test'\n";

if (!BLOCK) {
  // WARN-only mode — list every offender, never fail.
  if (offenders.length) {
    console.error(`\n⚠ WARN — ${offenders.length} spec(s) import \`test\` from '@playwright/test':\n`);
    offenders.forEach((f) => console.error('    ' + f));
    console.error(FIX_HINT);
  } else {
    console.log(`[cdp-guard] OK — all ${specs.length} spec(s) use the CDP fixture`);
  }
  process.exit(0);
}

// --block / ratchet mode. A baseline entry matches a spec by its relative path or, for a
// baseline written before the guard scanned sub-folders, by its bare file name.
const baseline = loadBaseline();
const isTolerated = (f) => baseline.has(f) || baseline.has(basename(f));
const newOffenders = offenders.filter((f) => !isTolerated(f));
const tolerated = offenders.filter(isTolerated);
// Baseline entries that are no longer offenders (migrated/deleted) — should be pruned.
const stale = [...baseline].filter((b) => !offenders.some((f) => f === b || basename(f) === b));

if (newOffenders.length) {
  console.error(
    `\n✖ FAILED — ${newOffenders.length} NEW spec(s) import \`test\` from '@playwright/test' ` +
      `(not in cdp-guard-baseline.json):\n`,
  );
  newOffenders.forEach((f) => console.error('    ' + f));
  console.error(FIX_HINT);
  console.error(
    '  New specs must use the CDP fixture. Add one to the baseline only when it truly cannot ' +
      '(e.g. it needs two browsers at once).\n',
  );
  process.exit(1);
}

if (tolerated.length) {
  console.error(
    `[cdp-guard] ratchet OK — 0 new offenders; ${tolerated.length} spec(s) tolerated by the baseline.`,
  );
}
if (stale.length) {
  console.error(
    `[cdp-guard] note — ${stale.length} baseline entr(y/ies) no longer offend; prune from cdp-guard-baseline.json:`,
  );
  stale.forEach((f) => console.error('    ' + f));
}
if (!tolerated.length && !stale.length) {
  console.log(`[cdp-guard] OK — all ${specs.length} spec(s) use the CDP fixture`);
}
process.exit(0);
