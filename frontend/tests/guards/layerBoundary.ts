// The FSD boundary check, ported from the Parking App (tests/guards/layerBoundary.ts) with this app's words.
// Rules:
//   1. imports point down only: app → pages → widgets → features → entities → shared;
//   2. a piece never reaches a server call: a file in a `ui` segment never imports an `api` segment, directly,
//      through a barrel's re-export, or by a dynamic import();
//   3. slices of one layer never import each other (FSD's sideways rule);
//   4. `shared` names no business thing (trip, route, checkpoint, …) in its code, strings or file names.
// Known limits (as in the Parking App): an import path built at run time is not read; a word split and joined at
// run time is not seen; comments are not read for rule 4.
export type Files = ReadonlyMap<string, string>;

const LAYERS = ['app', 'pages', 'widgets', 'features', 'entities', 'shared'] as const;
const RANK: Record<string, number> = Object.fromEntries(LAYERS.map((l, i) => [l, i]));
const SLICED = new Set(['pages', 'widgets', 'features', 'entities']);
export const BUSINESS_WORDS = [
  'trip', 'trips', 'route', 'routes', 'checkpoint', 'checkpoints', 'weather', 'risk', 'risks', 'truck', 'trucks',
  'heatmap', 'forecast', 'wind', 'rain', 'snow', 'hos', 'incident', 'incidents', 'departure', 'advisor',
];

const IMPORT_RE = /(?:import|export)\s+(?:type\s+)?(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
const REEXPORT_RE = /export\s+(?:type\s+)?(?:\*|\{[^}]*\})(?:\s+as\s+\w+)?\s+from\s+['"]([^'"]+)['"]/g;

function specifiers(text: string, re: RegExp): string[] {
  return [...text.matchAll(re)].map((m) => (m[1] ?? m[2]) as string);
}

const dir = (p: string) => p.slice(0, p.lastIndexOf('/'));
function join(base: string, rel: string): string {
  const parts = base.split('/');
  for (const seg of rel.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg !== '.') parts.push(seg);
  }
  return parts.join('/');
}

/** The file a specifier names: relative, or the `@/` alias for src/ (a folder stands for its index). */
export function resolve(from: string, spec: string, files: Files): string | null {
  let raw: string;
  if (spec.startsWith('@/')) raw = `src/${spec.slice(2)}`;
  else if (spec.startsWith('.')) raw = join(dir(from), spec);
  else return null;
  raw = raw.replace(/\.js$/, '');
  for (const c of [raw, `${raw}.ts`, `${raw}.tsx`, `${raw}/index.ts`, `${raw}/index.tsx`]) if (files.has(c)) return c;
  return null;
}

export function place(path: string): { layer: string; slice: string | null; segment: string | null } | null {
  const m = /^src\/([^/]+)\/(.*)$/.exec(path);
  if (!m || !(LAYERS as readonly string[]).includes(m[1]!)) return null;
  const layer = m[1]!;
  const rest = m[2]!.split('/');
  if (SLICED.has(layer)) {
    const slice = rest.length > 1 ? rest[0]! : null;
    return { layer, slice, segment: rest.length > 2 ? rest[1]! : null };
  }
  return { layer, slice: null, segment: rest.length > 1 ? rest[0]! : null };
}

function reached(from: string, spec: string, files: Files): string[] {
  const first = resolve(from, spec, files);
  if (!first) return [];
  const out = new Set<string>([first]);
  const queue = [first];
  while (queue.length) {
    const f = queue.shift()!;
    for (const s of specifiers(files.get(f) ?? '', REEXPORT_RE)) {
      const r = resolve(f, s, files);
      if (r && !out.has(r)) { out.add(r); queue.push(r); }
    }
  }
  return [...out];
}

function stripComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
}

export function codeWords(text: string): string[] {
  return (stripComments(text).match(/[A-Za-z][A-Za-z0-9]*/g) ?? [])
    .flatMap((t) => t.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').split(' '))
    .map((w) => w.toLowerCase());
}

export function layerProblems(files: Files): string[] {
  const out: string[] = [];
  const business = new Set(BUSINESS_WORDS);
  for (const [path, text] of files) {
    const at = place(path);
    if (!at) continue;
    for (const spec of specifiers(text, IMPORT_RE)) {
      const direct = resolve(path, spec, files);
      const directTo = direct ? place(direct) : null;
      if (directTo && RANK[directTo.layer]! < RANK[at.layer]!) {
        out.push(`${path}: imports up a layer (${at.layer} → ${directTo.layer}) through '${spec}'`);
      }
      for (const target of reached(path, spec, files)) {
        const to = place(target);
        if (!to) continue;
        if (at.segment === 'ui' && to.segment === 'api') out.push(`${path}: a piece reaches a server call (${target}) through '${spec}'`);
        if (SLICED.has(at.layer) && at.layer === to.layer && at.slice && to.slice && at.slice !== to.slice) {
          out.push(`${path}: the ${at.layer} slice '${at.slice}' imports the sibling slice '${to.slice}' (${target})`);
        }
      }
    }
    if (at.layer === 'shared') {
      const names = new Set([...codeWords(text), ...codeWords(path.replace(/\.[jt]sx?$/, ''))]);
      for (const w of names) if (business.has(w)) out.push(`${path}: shared names the business thing '${w}'`);
    }
  }
  return [...new Set(out)];
}
