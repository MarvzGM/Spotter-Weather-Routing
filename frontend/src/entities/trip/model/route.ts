// A planned route as POST /api/trips returns it, and the plain-words helpers every route view shares (answer card,
// bubbles, compare cards, map legs). Pure functions: no fetching, no DOM.
import { distanceMiles, formatWhole } from '../../../shared/lib';

export const LEVELS = ['low', 'moderate', 'high', 'severe', 'no_travel'] as const;
export type Level = (typeof LEVELS)[number];

export interface Checkpoint {
  mile: number;
  lat: number;
  lon: number;
  /** UTC ISO time the truck reaches it. */
  eta: string;
  /** IANA zone for showing the ETA in local time. */
  tz: string;
  cell: number;
  gust_mph: number | null;
  wind_mph: number | null;
  rain_in_hr: number | null;
  snow_in_hr: number | null;
  level: Level | 'no_forecast';
  reasons: string[];
}

export interface RouteSummary {
  via: string | null;
  has_tolls: boolean;
  problems: Record<string, number>;
  problem_causes: Record<string, number[]>;
  traffic_delay_s: number;
  incident_ids: string[];
}

export interface Route {
  id: string;
  name: string;
  distance_mi: number;
  drive_s: number;
  trip_s: number;
  arrival: string;
  miles_by_level: Record<Level, number>;
  avg_risk: number;
  flags: string[];
  summary: RouteSummary;
  /** Simplified line, [lat, lon] pairs from start to finish. */
  geometry: Array<[number, number]>;
  checkpoints: Checkpoint[];
}

export const LEVEL_WORD: Record<Level | 'no_forecast', string> = {
  low: 'Low', moderate: 'Moderate', high: 'High', severe: 'Severe', no_travel: 'No Travel', no_forecast: 'No forecast',
};

/** The CSS role that colours a level (always shown with its word, never colour alone). */
export function levelColor(level: Level | 'no_forecast'): string {
  return level === 'no_forecast' ? 'var(--color-text-muted)' : `var(--risk-${level === 'no_travel' ? 'notravel' : level})`;
}

const rank = (l: Level | 'no_forecast') => (l === 'no_forecast' ? -1 : LEVELS.indexOf(l));

// ── time ──

/** "16 h 22 min" (or "16 h 22" short, for bubbles); under an hour "45 min". */
export function formatDuration(seconds: number, short = false): string {
  const total = Math.max(0, Math.round(seconds / 60));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return `${m} min`;
  if (short) return `${h} h ${String(m).padStart(2, '0')}`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** "Sat 00:22" in the given zone (the browser's when none is given). */
export function localDayTime(iso: string, tz?: string): string {
  const d = new Date(iso);
  const opts: Intl.DateTimeFormatOptions = { weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', ...(tz ? { timeZone: tz } : {}) };
  return new Intl.DateTimeFormat('en-GB', opts).format(d).replace(',', '');
}

/** "08:25" in the checkpoint's own zone. */
export function localTime(iso: string, tz?: string): string {
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', ...(tz ? { timeZone: tz } : {}) }).format(new Date(iso));
}

// ── per-route facts ──

export type Traffic = 'free' | 'slow' | 'heavy';
export const TRAFFIC_WORD: Record<Traffic, string> = { free: 'Light traffic', slow: 'Slow traffic', heavy: 'Heavy traffic' };

/** Traffic from the share of drive time that is delay: under 5 % light, under 15 % slow, else heavy. */
export function trafficOf(r: Route): Traffic {
  const share = r.drive_s > 0 ? r.summary.traffic_delay_s / r.drive_s : 0;
  return share < 0.05 ? 'free' : share < 0.15 ? 'slow' : 'heavy';
}

export function fastest(routes: Route[]): Route | undefined {
  return routes.reduce<Route | undefined>((best, r) => (!best || r.trip_s < best.trip_s ? r : best), undefined);
}

/** The short tag on a bubble or card: the recommended route is "Safest", the quickest other one "Fastest". */
export function routeTags(routes: Route[], recommendedId: string | null): Record<string, string> {
  const tags: Record<string, string> = {};
  if (recommendedId) tags[recommendedId] = 'Safest';
  const quick = fastest(routes);
  if (quick && routes.length > 1) tags[quick.id] = quick.id === recommendedId ? 'Safest · Fastest' : 'Fastest';
  return tags;
}

/** "2 h 35 min longer than Route A", or "Fastest route". */
export function timeVersus(r: Route, routes: Route[]): string {
  const quick = fastest(routes);
  if (!quick || quick.id === r.id || routes.length < 2) return 'Fastest route';
  const extra = r.trip_s - quick.trip_s;
  return extra < 60 ? `Same time as ${quick.name}` : `${formatDuration(extra)} longer than ${quick.name}`;
}

/** Whether the load rules leave this route drivable: no No Travel and no Severe mile is "Safe for your load". */
export function loadFact(r: Route, loadLb: number): { text: string; tone: 'good' | 'mid' | 'bad' } {
  const lb = `${formatWhole(loadLb)} lb`;
  if (r.miles_by_level.no_travel > 0) return { text: `${Math.round(r.miles_by_level.no_travel)} mi No Travel for ${lb}`, tone: 'bad' };
  if (r.miles_by_level.severe > 0) return { text: `${Math.round(r.miles_by_level.severe)} mi Severe for ${lb}`, tone: 'mid' };
  return { text: 'Safe for your load', tone: 'good' };
}

const PROBLEM_WORD: Record<string, [string, string]> = {
  ROAD_WORK: ['road work', 'road works'], ROAD_CLOSURE: ['closure', 'closures'], JAM: ['jam', 'jams'],
  ACCIDENT: ['crash', 'crashes'], OTHER: ['other problem', 'other problems'],
};

/** "3 road works · 2 other problems", or "No road problems reported". */
export function problemsText(s: RouteSummary): string {
  const parts = Object.entries(s.problems).filter(([, n]) => n > 0).map(([k, n]) => {
    const [one, many] = PROBLEM_WORD[k] ?? [k.toLowerCase().replace(/_/g, ' '), k.toLowerCase().replace(/_/g, ' ')];
    return `${n} ${n === 1 ? one : many}`;
  });
  return parts.length ? parts.join(' · ') : 'No road problems reported';
}

/** The first word of a checkpoint's main cause: "wind gusts", "rain", "snow". */
function cause(c: Checkpoint): string {
  const first = c.reasons[0]?.toLowerCase() ?? '';
  if (first.startsWith('wind')) return 'wind gusts';
  if (first.startsWith('rain')) return 'rain';
  if (first.startsWith('snow')) return 'snow';
  return first.replace(/\s+\d.*$/, '') || 'weather';
}

/** One plain weather sentence for the route, from its checkpoints (plan AC21). */
export function weatherSentence(r: Route): string {
  const known = r.checkpoints.filter((c) => c.level !== 'no_forecast');
  if (!known.length) return 'No forecast for this trip yet.';
  const worst = known.reduce((w, c) => (rank(c.level) > rank(w.level) ? c : w));
  if (worst.level === 'low') return 'Clear all the way.';
  const first = known.find((c) => c.level === worst.level)!;
  const span = known.filter((c) => c.level === worst.level);
  const where = span.length > 1 ? `from mile ${formatWhole(first.mile)}` : `near mile ${formatWhole(first.mile)}`;
  return `Mostly clear; ${LEVEL_WORD[worst.level].toLowerCase()} ${cause(first)} ${where}, around ${localTime(first.eta, first.tz)}.`;
}

/** Start → finish runs of one level, in miles, for the risk strip. */
export function levelRuns(r: Route): Array<{ level: Level | 'no_forecast'; miles: number }> {
  const cps = r.checkpoints;
  const runs: Array<{ level: Level | 'no_forecast'; miles: number }> = [];
  cps.forEach((c, i) => {
    const from = i === 0 ? 0 : (cps[i - 1]!.mile + c.mile) / 2;
    const to = i === cps.length - 1 ? r.distance_mi : (c.mile + cps[i + 1]!.mile) / 2;
    const last = runs[runs.length - 1];
    if (last && last.level === c.level) last.miles += to - from;
    else runs.push({ level: c.level, miles: to - from });
  });
  return runs;
}

// ── map geometry ──

export interface Leg { level: Level | 'no_forecast'; coords: Array<[number, number]> }

/**
 * The route line cut into runs of one level (each checkpoint colours the miles nearest to it, as the server's
 * mile counts do). Coordinates come out as [lon, lat] for the map.
 */
export function routeLegs(r: Route): Leg[] {
  const g = r.geometry;
  if (g.length < 2 || !r.checkpoints.length) return [{ level: 'no_forecast', coords: g.map(([la, lo]) => [lo, la]) }];
  const along = [0];
  for (let i = 1; i < g.length; i++) {
    along.push(along[i - 1]! + distanceMiles({ lat: g[i - 1]![0], lon: g[i - 1]![1] }, { lat: g[i]![0], lon: g[i]![1] }));
  }
  const scale = along[along.length - 1]! > 0 ? r.distance_mi / along[along.length - 1]! : 1;
  const cps = r.checkpoints;
  const levelAt = (mile: number) => {
    let k = 0;
    while (k < cps.length - 1 && (cps[k]!.mile + cps[k + 1]!.mile) / 2 <= mile) k++;
    return cps[k]!.level;
  };
  const legs: Leg[] = [];
  for (let i = 1; i < g.length; i++) {
    const level = levelAt(((along[i - 1]! + along[i]!) / 2) * scale);
    const a: [number, number] = [g[i - 1]![1], g[i - 1]![0]];
    const b: [number, number] = [g[i]![1], g[i]![0]];
    const last = legs[legs.length - 1];
    if (last && last.level === level) last.coords.push(b);
    else legs.push({ level, coords: [a, b] });
  }
  return legs;
}

/** How far along the route the truck is at `iso` (miles), from the checkpoint ETAs; clamped to start and finish. */
export function mileAt(r: Route, iso: string): number {
  const t = Date.parse(iso);
  const cps = r.checkpoints;
  if (!cps.length) return 0;
  if (t <= Date.parse(cps[0]!.eta)) return cps[0]!.mile;
  for (let i = 1; i < cps.length; i++) {
    const a = cps[i - 1]!, b = cps[i]!;
    const ta = Date.parse(a.eta), tb = Date.parse(b.eta);
    if (t <= tb) return tb > ta ? a.mile + ((b.mile - a.mile) * (t - ta)) / (tb - ta) : b.mile;
  }
  return cps[cps.length - 1]!.mile;
}

/** The [lon, lat] point `mile` miles along the route's line (the line's length is scaled to the route distance). */
export function pointAtMile(r: Route, mile: number): [number, number] {
  const g = r.geometry;
  if (!g.length) return [0, 0];
  const steps: number[] = [];
  let total = 0;
  for (let i = 1; i < g.length; i++) {
    const d = distanceMiles({ lat: g[i - 1]![0], lon: g[i - 1]![1] }, { lat: g[i]![0], lon: g[i]![1] });
    steps.push(d);
    total += d;
  }
  let left = Math.max(0, Math.min(r.distance_mi, mile)) * (r.distance_mi > 0 && total > 0 ? total / r.distance_mi : 0);
  for (let i = 1; i < g.length; i++) {
    const d = steps[i - 1]!;
    if (left <= d) {
      const f = d > 0 ? left / d : 0;
      return [g[i - 1]![1] + (g[i]![1] - g[i - 1]![1]) * f, g[i - 1]![0] + (g[i]![0] - g[i - 1]![0]) * f];
    }
    left -= d;
  }
  const end = g[g.length - 1]!;
  return [end[1], end[0]];
}

/** Where a route's bubble sits: a point part-way along it, staggered per route so bubbles do not stack. */
export function bubblePoint(r: Route, index: number): [number, number] {
  const g = r.geometry;
  const at = g[Math.min(g.length - 1, Math.max(0, Math.round((0.38 + 0.14 * index) * (g.length - 1))))]!;
  return [at[1], at[0]];
}

/** [[west, south], [east, north]] over every route. */
export function boundsOf(routes: Route[]): [[number, number], [number, number]] | null {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const r of routes) for (const [la, lo] of r.geometry) { w = Math.min(w, lo); e = Math.max(e, lo); s = Math.min(s, la); n = Math.max(n, la); }
  return Number.isFinite(w) ? [[w, s], [e, n]] : null;
}
