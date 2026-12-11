// Drive mode's arithmetic (plan T8b, AC22). Pure: the position comes in, the words come out. Where the truck is on
// the chosen route (snapped to its line), how far is left, the new arrival from the real position, and one calm
// alert read from the trip's `checkpoint_hours` (two bytes per UTC hour per checkpoint cell: level 0–4 or 5 = no
// forecast, then the cause 0 none / 1 wind / 2 rain / 3 snow). No turn-by-turn.
import nearestPointOnLine from '@turf/nearest-point-on-line';
import { distanceMiles } from '../../../shared/lib';
import { NO_FORECAST_BYTE } from './heatmap';
import type { Route } from './route';

export interface CheckpointHours {
  /** UTC hour of index 0 ("2026-12-12T14:00Z"). */
  start: string;
  hours: number;
  cells: Array<[number, number]>;
  /** base64 per cell: [level, cause] for each hour. */
  data: string[];
}

/** A High-or-worse checkpoint this close ahead raises the alert. */
export const ALERT_AHEAD_MI = 50;
/** Note r5-f7: past this age the plan's forecast is too old to warn from; the driver is asked to plan again. */
export const FORECAST_MAX_AGE_H = 6;
const HOUR_MS = 3_600_000;
const HIGH = 2;

export const CAUSE_WORDS: Record<number, string> = { 0: 'Bad weather', 1: 'Strong winds', 2: 'Heavy rain', 3: 'Snow' };

export const DRIVE_WORDS = {
  early: "You're starting before your planned time — plan again from now for current weather",
  replan: 'Plan again for current weather',
  stop: 'Stop at the next rest area.',
} as const;

export type DriveAlert =
  | { kind: 'weather'; lead: string; level: number; milesAhead: number }
  | { kind: 'replan'; text: string }
  | { kind: 'early'; text: string };

/** Each checkpoint cell's bytes, decoded once per plan. */
export function decodeHours(ch: CheckpointHours): Uint8Array[] {
  return ch.data.map((b64) => {
    const raw = atob(b64);
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  });
}

/** The point on the route nearest to the driver ([lon, lat]) and how many route miles along it lies. */
export function snapToRoute(r: Route, lon: number, lat: number): { point: [number, number]; mile: number; offMi: number } {
  const coordinates = r.geometry.map(([la, lo]) => [lo, la]);
  if (coordinates.length < 2) return { point: [lon, lat], mile: 0, offMi: 0 };
  const hit = nearestPointOnLine({ type: 'LineString', coordinates }, [lon, lat], { units: 'miles' });
  let length = 0;
  for (let i = 1; i < r.geometry.length; i++) {
    length += distanceMiles({ lat: r.geometry[i - 1]![0], lon: r.geometry[i - 1]![1] }, { lat: r.geometry[i]![0], lon: r.geometry[i]![1] });
  }
  const mile = length > 0 ? Math.min(r.distance_mi, (hit.properties.totalDistance * r.distance_mi) / length) : 0;
  const [plon, plat] = hit.geometry.coordinates as [number, number];
  return { point: [plon, plat], mile, offMi: hit.properties.pointDistance };
}

/** When the plan had the truck at `mile` (ms), from the checkpoint ETAs (the inverse of mileAt). */
export function plannedTimeAt(r: Route, mile: number): number {
  const cps = r.checkpoints;
  if (!cps.length) return Date.parse(r.arrival);
  if (mile <= cps[0]!.mile) return Date.parse(cps[0]!.eta);
  for (let i = 1; i < cps.length; i++) {
    const a = cps[i - 1]!, b = cps[i]!;
    if (mile <= b.mile) {
      const ta = Date.parse(a.eta), tb = Date.parse(b.eta);
      return b.mile > a.mile ? ta + ((tb - ta) * (mile - a.mile)) / (b.mile - a.mile) : tb;
    }
  }
  return Date.parse(cps[cps.length - 1]!.eta);
}

export interface DriveStatus {
  milesLeft: number;
  /** New arrival (UTC ISO): the planned one moved by how early or late the truck is at this mile. */
  arrival: string;
  alert: DriveAlert | null;
}

/**
 * Where things stand at `mile` and `now`. The remaining checkpoints are re-timed by the truck's delay; each one's
 * hour index is its re-timed ETA − `start`, rounded to the hour. Order of answers:
 * 1. any remaining checkpoint before `start` (index < 0 — the one early-start trigger, note r5-f2) → "early";
 * 2. the forecast is older than FORECAST_MAX_AGE_H (note r5-f7) → "replan";
 * 3. the first checkpoint within ALERT_AHEAD_MI whose hour is outside [0, hours) or "no forecast" → "replan",
 *    or which is High or worse → a weather alert naming its cause.
 */
export function driveStatus(
  r: Route, ch: CheckpointHours, cells: Uint8Array[], mile: number, now: Date, forecastAt: string,
): DriveStatus {
  const delay = now.getTime() - plannedTimeAt(r, mile);
  const status = (alert: DriveAlert | null): DriveStatus => ({
    milesLeft: Math.max(0, r.distance_mi - mile),
    arrival: new Date(Date.parse(r.arrival) + delay).toISOString(),
    alert,
  });
  const start = Date.parse(ch.start);
  const ahead = r.checkpoints.filter((c) => c.mile > mile);
  const index = (eta: string) => Math.round((Date.parse(eta) + delay - start) / HOUR_MS);

  if (ahead.some((c) => index(c.eta) < 0)) return status({ kind: 'early', text: DRIVE_WORDS.early });

  const age = (now.getTime() - Date.parse(forecastAt)) / HOUR_MS;
  if (age > FORECAST_MAX_AGE_H) {
    return status({ kind: 'replan', text: `The forecast is ${Math.floor(age)} h old — ${DRIVE_WORDS.replan.toLowerCase()}` });
  }

  for (const c of ahead) {
    const milesAhead = c.mile - mile;
    if (milesAhead > ALERT_AHEAD_MI) break;
    const i = index(c.eta);
    const bytes = cells[c.cell];
    if (i >= ch.hours || !bytes || 2 * i + 1 >= bytes.length) return status({ kind: 'replan', text: DRIVE_WORDS.replan });
    const level = bytes[2 * i]!;
    if (level >= NO_FORECAST_BYTE) return status({ kind: 'replan', text: DRIVE_WORDS.replan });
    if (level >= HIGH) {
      const cause = CAUSE_WORDS[bytes[2 * i + 1]!] ?? CAUSE_WORDS[0]!;
      return status({ kind: 'weather', lead: `${cause} in ${Math.max(1, Math.round(milesAhead))} miles.`, level, milesAhead });
    }
  }
  return status(null);
}
