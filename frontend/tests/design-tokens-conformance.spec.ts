/**
 * Design-token conformance spec — project-level, dropped by
 * `/project-design-tokens bootstrap` (fullstack-skill-pack).
 *
 * Two assertions, and only two (one spec per project, not per feature):
 *   1. CARDINAL RULE — the semantic tier and every dark override block
 *      ([data-theme="dark"], .dark, @media (prefers-color-scheme: dark)) in
 *      the registered token file alias primitives via var(...); they never
 *      hold a raw hex value.
 *   2. BASELINE RATCHET — the project-wide raw-value count (raw hex, raw px
 *      lengths, raw z-index numbers, Tailwind arbitrary-value utilities) is
 *      <= design_tokens.baseline recorded in the stack marker. Sweeps lower
 *      the baseline; CI fails on regression, never on legacy.
 *
 * Config source: .claude/fullstack-skill-pack.stack.json -> design_tokens
 *   { source, enforced, baseline, allowlist[] }
 *
 * Stub: swap the vitest import for @jest/globals if this project uses Jest.
 * Stub: adjust SCAN_ROOTS if styled code lives outside src/.
 */
import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";

// Vitest runs from frontend/; the stack marker lives at the repo root.
const FRONTEND_ROOT = process.cwd();
const PROJECT_ROOT = path.resolve(FRONTEND_ROOT, "..");
const MARKER = path.join(PROJECT_ROOT, ".claude", "fullstack-skill-pack.stack.json");
const SCAN_ROOTS = ["frontend/src"];
const STYLE_SUFFIXES = new Set([
  ".css", ".scss", ".sass", ".less",
  ".jsx", ".tsx", ".js", ".ts", ".vue", ".svelte", ".html", ".astro",
  ".liquid",
]);
const EXCLUDED_DIRS = new Set([
  "node_modules", "dist", "build", ".git", ".next", "__generated__",
  "vendor", "coverage", ".turbo", "out",
]);

// Boundary-matched raw-value detectors (mirrors the plugin's token-verify
// primitive; never bare substring containment).
const RAW_HEX = /(?<![\w[&])#[0-9a-fA-F]{3,8}\b/g;
const RAW_PX = /(?<![\w.[-])\d+(?:\.\d+)?px\b/g;
const RAW_ZINDEX = /(?<![\w-])z-index\s*:\s*-?\d+\b/g;
const TW_ARBITRARY = /(?<![\w-])[a-z][\w-]*-\[[^\]\s]+\]/g; // Tailwind arbitrary values

function readConfig(): { source: string; baseline: number; allowlist: string[] } {
  const cfg = JSON.parse(fs.readFileSync(MARKER, "utf-8"));
  const dt = cfg.design_tokens ?? {};
  return {
    source: dt.source ?? "",
    baseline: Number.isInteger(dt.baseline) ? dt.baseline : 0,
    allowlist: Array.isArray(dt.allowlist) ? dt.allowlist : [],
  };
}

function globToRegExp(glob: string): RegExp {
  const escaped = glob.replace(/[.+^${}()|\\]/g, "\\$&")
    .replace(/\*\*/g, " ").replace(/\*/g, "[^/]*").replace(/ /g, ".*")
    .replace(/\?/g, ".");
  return new RegExp(`^${escaped}$`);
}

function* walk(dir: string): Generator<string> {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (EXCLUDED_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (entry.isFile()) yield full;
  }
}

function countRawValues(text: string): number {
  let n = 0;
  for (const re of [RAW_HEX, RAW_PX, RAW_ZINDEX, TW_ARBITRARY]) {
    n += (text.match(re) ?? []).length;
  }
  return n;
}

// The three dark-theme conventions (mirrors the plugin's token-verify
// check_cardinal_rule): [data-theme="dark"], the word-bounded `.dark` class
// (never `.darker` / `.dark-mode`), and @media (prefers-color-scheme: dark).
const DARK_SELECTORS = [
  /\[data-theme=["']dark["']\]/,
  /(?<![\w-])\.dark(?![\w-])/,
  /prefers-color-scheme\s*:\s*dark/,
];

function isDarkSelector(prelude: string): boolean {
  const s = prelude.replace(/\/\*[\s\S]*?\*\//g, "");
  return DARK_SELECTORS.some((re) => re.test(s));
}

/** Every OUTERMOST dark-theme block as [start, bodyStart, bodyEnd]; a dark
 *  block nested in another (`@media (prefers-color-scheme: dark) {
 *  :root:not([data-theme="light"]) {…} }`) is reported once, as its parent.
 *  A `;`-ended statement (`@custom-variant dark (...);`) is never a block. */
function darkBlocks(css: string): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = [];
  const open = /([^{};]*)\{/g;
  let m: RegExpExecArray | null;
  while ((m = open.exec(css)) !== null) {
    if (!isDarkSelector(m[1] ?? "")) continue;
    let depth = 1;
    let i = m.index + m[0].length;
    const bodyStart = i;
    while (i < css.length && depth > 0) {
      if (css[i] === "{") depth += 1;
      else if (css[i] === "}") depth -= 1;
      i += 1;
    }
    const bodyEnd = depth === 0 ? i - 1 : i;
    out.push([m.index, bodyStart, bodyEnd]);
    open.lastIndex = bodyEnd + 1;
  }
  return out;
}

describe("design-token conformance", () => {
  const cfg = readConfig();
  const tokenFile = path.join(PROJECT_ROOT, cfg.source);

  it("cardinal rule: SEMANTIC tier aliases primitives only (no raw hex)", () => {
    const css = fs.readFileSync(tokenFile, "utf-8");
    const semStart = css.search(/TIER\s*2\s*[—–-]+\s*SEMANTIC/i);
    if (semStart === -1) return; // 2-tier reduced form without markers is legal
    const semEndMatch = css.slice(semStart).search(/TIER\s*3\s*[—–-]+\s*COMPONENT/i);
    const semEnd = semEndMatch === -1 ? css.length : semStart + semEndMatch;
    // dark blocks inside the slice are asserted separately below
    let withoutDark = "";
    let cursor = semStart;
    for (const [start, , end] of darkBlocks(css)) {
      if (end < semStart || start > semEnd) continue;
      withoutDark += css.slice(cursor, Math.max(cursor, start));
      cursor = Math.max(cursor, end + 1);
    }
    if (cursor < semEnd) withoutDark += css.slice(cursor, semEnd);
    expect(withoutDark.match(RAW_HEX) ?? []).toEqual([]);
  });

  it('cardinal rule: dark overrides ([data-theme="dark"], .dark, prefers-color-scheme) alias primitives only', () => {
    const css = fs.readFileSync(tokenFile, "utf-8");
    for (const [, bodyStart, bodyEnd] of darkBlocks(css)) {
      expect(css.slice(bodyStart, bodyEnd).match(RAW_HEX) ?? []).toEqual([]);
    }
  });

  it("baseline ratchet: raw-value count never regresses above design_tokens.baseline", () => {
    const allow = cfg.allowlist.map(globToRegExp);
    const tokenResolved = path.resolve(tokenFile);
    let count = 0;
    for (const rootName of SCAN_ROOTS) {
      const root = path.join(PROJECT_ROOT, rootName);
      if (!fs.existsSync(root)) continue;
      for (const file of walk(root)) {
        if (!STYLE_SUFFIXES.has(path.extname(file).toLowerCase())) continue;
        if (path.resolve(file) === tokenResolved) continue; // primitives live there
        const rel = path.relative(PROJECT_ROOT, file).split(path.sep).join("/");
        if (allow.some((re) => re.test(rel))) continue;
        count += countRawValues(fs.readFileSync(file, "utf-8"));
      }
    }
    expect(count).toBeLessThanOrEqual(cfg.baseline);
  });
});
