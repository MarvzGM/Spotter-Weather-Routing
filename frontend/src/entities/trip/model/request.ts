// The trip request and its rules — the same limits and the same words as the server's serializer
// (backend/routing/api/serializers.py), so the form, a reloaded planner URL and a share link are all checked alike
// before the server checks them again.
import { distanceMiles, isLatLon, toOffsetIso, type NamedPoint } from '../../../shared/lib';

/** A trip end: the picked label (3–120 characters, as the server allows) and its point. */
export type Place = NamedPoint;

export function isPlace(value: unknown): value is Place {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return typeof v.label === 'string' && v.label.trim().length >= 3 && v.label.length <= 120 && isLatLon({ lat: v.lat, lon: v.lon });
}

export const LOAD_MIN_LB = 1_000;
export const LOAD_MAX_LB = 80_000;
export const INTERVALS = [10, 25, 50] as const;
export type Interval = (typeof INTERVALS)[number];
export const DEFAULT_INTERVAL: Interval = 25;
export const MIN_SEPARATION_MI = 1;
const HOUR_MS = 3_600_000;
export const EARLIEST_MS = HOUR_MS;           // at most 1 hour ago
export const LATEST_MS = 12 * 24 * HOUR_MS;   // at most 12 days ahead

export interface TripRequest {
  origin: Place;
  destination: Place;
  /** ISO 8601 with offset. */
  departure: string;
  load_lb: number;
  interval_mi: Interval;
  hos: boolean;
}

export type TripField = 'origin' | 'destination' | 'departure' | 'load_lb' | 'interval_mi';
export type FieldErrors = Partial<Record<TripField, string>>;

export const WORDS = {
  origin: 'Pick a start from the list.',
  destination: 'Pick a destination from the list.',
  tooClose: 'Pick a destination at least 1 mile from the start.',
  noDeparture: 'Pick a date and time.',
  tooEarly: 'Departure can be at most 1 hour ago.',
  tooLate: 'Departure can be at most 12 days ahead — the forecast ends after that.',
  load: `Load must be ${LOAD_MIN_LB.toLocaleString('en-US')}–${LOAD_MAX_LB.toLocaleString('en-US')} lb.`,
  interval: 'Checkpoint spacing must be 10, 25 or 50 miles.',
} as const;

export function isInterval(n: unknown): n is Interval {
  return typeof n === 'number' && (INTERVALS as readonly number[]).includes(n);
}

/** The rule check for the parts the form or a link supplies. `departure` is the parsed instant (null = missing). */
export function checkParts(parts: {
  origin: Place | null; destination: Place | null; departure: Date | null; load: number | null; interval: number;
}, now: Date): FieldErrors {
  const errors: FieldErrors = {};
  if (!parts.origin) errors.origin = WORDS.origin;
  if (!parts.destination) errors.destination = WORDS.destination;
  else if (parts.origin && distanceMiles(parts.origin, parts.destination) < MIN_SEPARATION_MI) errors.destination = WORDS.tooClose;
  if (!parts.departure) errors.departure = WORDS.noDeparture;
  else if (parts.departure.getTime() < now.getTime() - EARLIEST_MS) errors.departure = WORDS.tooEarly;
  else if (parts.departure.getTime() > now.getTime() + LATEST_MS) errors.departure = WORDS.tooLate;
  if (parts.load === null || !Number.isInteger(parts.load) || parts.load < LOAD_MIN_LB || parts.load > LOAD_MAX_LB) errors.load_lb = WORDS.load;
  if (!isInterval(parts.interval)) errors.interval_mi = WORDS.interval;
  return errors;
}

/** A whole number from what was typed ("38,000" and "38000" both count); null for anything else. */
export function parseLoad(text: string): number | null {
  const clean = text.replace(/[,\s_]/g, '');
  if (!/^\d+$/.test(clean)) return null;
  const n = Number(clean);
  return Number.isSafeInteger(n) ? n : null;
}

// ── Query form (planner URL and share link carry the same ~200 characters; plan T7/T8, note r5-f6) ──

const KEYS = ['from', 'from_lat', 'from_lon', 'to', 'to_lat', 'to_lon', 'leave', 'load_lb', 'interval_mi', 'hos'] as const;

const round5 = (n: number) => Math.round(n * 1e5) / 1e5;

export function encodeQuery(r: TripRequest): string {
  const q = new URLSearchParams();
  q.set('from', r.origin.label);
  q.set('from_lat', String(round5(r.origin.lat)));
  q.set('from_lon', String(round5(r.origin.lon)));
  q.set('to', r.destination.label);
  q.set('to_lat', String(round5(r.destination.lat)));
  q.set('to_lon', String(round5(r.destination.lon)));
  q.set('leave', r.departure);
  q.set('load_lb', String(r.load_lb));
  q.set('interval_mi', String(r.interval_mi));
  q.set('hos', r.hos ? '1' : '0');
  return q.toString();
}

const num = (v: string | null) => (v !== null && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : NaN);

/** The request a query holds, or null when any part is missing or malformed (shape only — rules come after). */
export function decodeQuery(search: string): TripRequest | null {
  const q = new URLSearchParams(search);
  if (!KEYS.every((k) => q.has(k))) return null;
  const origin = { label: (q.get('from') ?? '').trim(), lat: num(q.get('from_lat')), lon: num(q.get('from_lon')) };
  const destination = { label: (q.get('to') ?? '').trim(), lat: num(q.get('to_lat')), lon: num(q.get('to_lon')) };
  const leave = q.get('leave') ?? '';
  const load = num(q.get('load_lb'));
  const interval = num(q.get('interval_mi'));
  const hos = q.get('hos');
  if (!isPlace(origin) || !isPlace(destination)) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?([+-]\d{2}:\d{2}|Z)$/.test(leave) || Number.isNaN(Date.parse(leave))) return null;
  if (!Number.isInteger(load) || !isInterval(interval) || (hos !== '0' && hos !== '1')) return null;
  return { origin, destination, departure: leave, load_lb: load, interval_mi: interval, hos: hos === '1' };
}

/**
 * Note r5-f1: a departure that has already passed is moved to now BEFORE the rule check, so an old link or a
 * reloaded planner plans from now (and says so) instead of failing the "at most 1 hour ago" rule.
 */
export function startNowIfPassed(r: TripRequest, now: Date): { request: TripRequest; movedFrom: Date | null } {
  const at = new Date(r.departure);
  if (at.getTime() >= now.getTime()) return { request: r, movedFrom: null };
  return { request: { ...r, departure: toOffsetIso(now) }, movedFrom: at };
}

/** The rule check for a whole request (a link or a reload). */
export function checkRequest(r: TripRequest, now: Date): FieldErrors {
  return checkParts({
    origin: r.origin, destination: r.destination, departure: new Date(r.departure), load: r.load_lb, interval: r.interval_mi,
  }, now);
}

/**
 * A trip query (a share link or a reloaded planner) read the way the form reads its fields: shape, then a passed
 * departure moved to now, then the same rules as the form. `request` is null when any of it fails.
 */
export function readTripQuery(search: string, now: Date): { request: TripRequest | null; movedFrom: Date | null } {
  const asked = decodeQuery(search);
  if (!asked) return { request: null, movedFrom: null };
  const { request, movedFrom } = startNowIfPassed(asked, now);
  return Object.keys(checkRequest(request, now)).length ? { request: null, movedFrom: null } : { request, movedFrom };
}
