// The form's draft (what the fields hold, as typed) and its turn into a request. Rules come from the trip entity,
// so the words match the server's. Nothing is clamped while typing: the load is read only when checked.
import { dateValue, fromLocalFields, nextWholeHour, timeValue, toOffsetIso } from '../../../shared/lib';
import type { Place } from '../../../entities/place';
import {
  DEFAULT_INTERVAL, checkParts, parseLoad, type FieldErrors, type Interval, type TripRequest,
} from '../../../entities/trip';

export interface Draft {
  origin: Place | null;
  destination: Place | null;
  date: string;
  time: string;
  load: string;
  interval: Interval;
  hos: boolean;
}

export const DEFAULT_LOAD = '38,000';

export function emptyDraft(now: Date): Draft {
  const at = nextWholeHour(now);
  return { origin: null, destination: null, date: dateValue(at), time: timeValue(at), load: DEFAULT_LOAD, interval: DEFAULT_INTERVAL, hos: false };
}

export function draftFrom(r: TripRequest): Draft {
  const at = new Date(r.departure);
  return {
    origin: r.origin, destination: r.destination, date: dateValue(at), time: timeValue(at),
    load: r.load_lb.toLocaleString('en-US'), interval: r.interval_mi, hos: r.hos,
  };
}

export function checkDraft(d: Draft, now: Date): FieldErrors {
  return checkParts({
    origin: d.origin, destination: d.destination, departure: fromLocalFields(d.date, d.time),
    load: parseLoad(d.load), interval: d.interval,
  }, now);
}

/** The request the draft makes, or null while any rule fails. */
export function toRequest(d: Draft, now: Date): TripRequest | null {
  if (Object.keys(checkDraft(d, now)).length) return null;
  return {
    origin: d.origin!, destination: d.destination!, departure: toOffsetIso(fromLocalFields(d.date, d.time)!),
    load_lb: parseLoad(d.load)!, interval_mi: d.interval, hos: d.hos,
  };
}
