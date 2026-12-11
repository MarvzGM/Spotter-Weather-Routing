// AC10 (unit half): the form's rules mirror the server's at every edge, the URL codec round-trips and refuses bad
// links, and a passed departure moves to now before the rule check (note r5-f1).
import { describe, expect, it } from 'vitest';
import {
  WORDS, checkParts, checkRequest, decodeQuery, encodeQuery, parseLoad, readTripQuery, startNowIfPassed, type TripRequest,
} from './request';

const NOW = new Date('2026-12-12T14:00:00Z');
const CHICAGO = { label: 'Chicago, IL', lat: 41.88, lon: -87.63 };
const DENVER = { label: 'Denver, CO', lat: 39.74, lon: -104.99 };
const MIN = 60_000;
const ok = { origin: CHICAGO, destination: DENVER, departure: new Date(NOW.getTime() + 60 * MIN), load: 38_000, interval: 25 };

describe('checkParts — the server serializer rules, at their edges', () => {
  it('passes a good trip', () => {
    expect(checkParts(ok, NOW)).toEqual({});
  });

  it('needs both places picked', () => {
    expect(checkParts({ ...ok, origin: null, destination: null }, NOW)).toEqual({ origin: WORDS.origin, destination: WORDS.destination });
  });

  it('refuses a destination under 1 mile from the start, allows one just over', () => {
    const near = { label: 'Near', lat: CHICAGO.lat + 0.0140, lon: CHICAGO.lon }; // ≈ 0.97 mi
    const far = { label: 'Far', lat: CHICAGO.lat + 0.0150, lon: CHICAGO.lon };   // ≈ 1.04 mi
    expect(checkParts({ ...ok, destination: CHICAGO }, NOW).destination).toBe(WORDS.tooClose);
    expect(checkParts({ ...ok, destination: near }, NOW).destination).toBe(WORDS.tooClose);
    expect(checkParts({ ...ok, destination: far }, NOW).destination).toBeUndefined();
  });

  it('allows departure from 1 hour ago to 12 days ahead, inclusive', () => {
    const at = (ms: number) => checkParts({ ...ok, departure: new Date(NOW.getTime() + ms) }, NOW).departure;
    expect(at(-60 * MIN)).toBeUndefined();
    expect(at(-60 * MIN - 1)).toBe(WORDS.tooEarly);
    expect(at(12 * 24 * 60 * MIN)).toBeUndefined();
    expect(at(12 * 24 * 60 * MIN + 1)).toBe(WORDS.tooLate);
    expect(checkParts({ ...ok, departure: null }, NOW).departure).toBe(WORDS.noDeparture);
  });

  it('allows a load of 1,000–80,000 lb, whole pounds only', () => {
    const load = (n: number | null) => checkParts({ ...ok, load: n }, NOW).load_lb;
    expect(load(999)).toBe(WORDS.load);
    expect(load(1_000)).toBeUndefined();
    expect(load(80_000)).toBeUndefined();
    expect(load(80_001)).toBe(WORDS.load);
    expect(load(38_000.5)).toBe(WORDS.load);
    expect(load(null)).toBe(WORDS.load);
  });

  it('allows only 10, 25 or 50 miles between checkpoints', () => {
    expect(checkParts({ ...ok, interval: 20 }, NOW).interval_mi).toBe(WORDS.interval);
    for (const n of [10, 25, 50]) expect(checkParts({ ...ok, interval: n }, NOW).interval_mi).toBeUndefined();
  });

  it('uses the server\'s own words', () => {
    expect(WORDS.load).toBe('Load must be 1,000–80,000 lb.');
    expect(WORDS.tooClose).toBe('Pick a destination at least 1 mile from the start.');
  });
});

describe('parseLoad — read when checked, never clamped while typing', () => {
  it('reads whole numbers with or without separators', () => {
    expect(parseLoad('38,000')).toBe(38_000);
    expect(parseLoad(' 38000 ')).toBe(38_000);
  });
  it('refuses anything else', () => {
    for (const t of ['', '38k', '-5', '3.5', '1e4', '38,000 lb']) expect(parseLoad(t)).toBeNull();
  });
});

const REQUEST: TripRequest = {
  origin: CHICAGO, destination: DENVER, departure: '2026-12-12T08:00-06:00', load_lb: 38_000, interval_mi: 25, hos: true,
};

describe('the URL form of a trip (planner reload and share link)', () => {
  it('round-trips, and stays about 200 characters', () => {
    const q = encodeQuery(REQUEST);
    expect(decodeQuery(q)).toEqual(REQUEST);
    expect(q.length).toBeLessThan(260);
  });

  it('keeps a label with commas, ampersands and accents intact', () => {
    const odd = { ...REQUEST, origin: { ...CHICAGO, label: 'Café & Co, St. Louis, MO' } };
    expect(decodeQuery(encodeQuery(odd))?.origin.label).toBe('Café & Co, St. Louis, MO');
  });

  it('refuses a link with a missing or malformed part', () => {
    const q = new URLSearchParams(encodeQuery(REQUEST));
    const broken = (k: string, v: string | null) => {
      const c = new URLSearchParams(q);
      if (v === null) c.delete(k); else c.set(k, v);
      return decodeQuery(c.toString());
    };
    expect(broken('to', null)).toBeNull();
    expect(broken('from_lat', '91')).toBeNull();
    expect(broken('from_lon', 'abc')).toBeNull();
    expect(broken('to', 'ab')).toBeNull();
    expect(broken('leave', '2026-12-12 08:00')).toBeNull();
    expect(broken('leave', '2026-12-12T08:00')).toBeNull(); // no offset
    expect(broken('load_lb', '38000.5')).toBeNull();
    expect(broken('interval_mi', '20')).toBeNull();
    expect(broken('hos', 'yes')).toBeNull();
    expect(decodeQuery('')).toBeNull();
  });
});

describe('note r5-f1: a passed departure moves to now before the rule check', () => {
  it('moves a departure 3 days ago to now and reports the old time; the rules then pass', () => {
    const old = { ...REQUEST, departure: '2026-12-09T08:00-06:00' };
    expect(checkRequest(old, NOW).departure).toBe(WORDS.tooEarly);
    const { request, movedFrom } = startNowIfPassed(old, NOW);
    expect(movedFrom?.toISOString()).toBe('2026-12-09T14:00:00.000Z');
    expect(new Date(request.departure).getTime()).toBeLessThanOrEqual(NOW.getTime());
    expect(NOW.getTime() - new Date(request.departure).getTime()).toBeLessThan(60_000);
    expect(checkRequest(request, NOW)).toEqual({});
  });

  it('leaves a future departure alone', () => {
    const later = { ...REQUEST, departure: '2026-12-13T08:00-06:00' };
    expect(startNowIfPassed(later, NOW)).toEqual({ request: later, movedFrom: null });
  });
});

describe('readTripQuery: a share link read with the form\'s rules (T8)', () => {
  it('accepts a good link as it is', () => {
    const later = { ...REQUEST, departure: '2026-12-13T08:00-06:00' };
    expect(readTripQuery(encodeQuery(later), NOW)).toEqual({ request: later, movedFrom: null });
  });
  it('plans a passed link from now and says when it was meant to leave', () => {
    const { request, movedFrom } = readTripQuery(encodeQuery({ ...REQUEST, departure: '2026-12-09T08:00-06:00' }), NOW);
    expect(movedFrom?.toISOString()).toBe('2026-12-09T14:00:00.000Z');
    expect(request).not.toBeNull();
  });
  it('refuses a link that breaks a rule or its shape', () => {
    expect(readTripQuery(encodeQuery({ ...REQUEST, load_lb: 99_000 }), NOW).request).toBeNull();
    expect(readTripQuery(encodeQuery({ ...REQUEST, destination: { ...CHICAGO } }), NOW).request).toBeNull();
    expect(readTripQuery(encodeQuery({ ...REQUEST, departure: '2026-12-30T08:00-06:00' }), NOW).request).toBeNull();
    expect(readTripQuery('from=x', NOW).request).toBeNull();
  });
});
