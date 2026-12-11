// T8b / AC22 (unit half): drive mode reads the trip's checkpoint_hours at each checkpoint's RE-TIMED hour, warns
// only for High or worse within 50 miles, says "Plan again" outside the window or at "no forecast", says the early
// start line when any remaining checkpoint falls before the window (the one trigger, note r5-f2), and asks for a new
// plan once the forecast is over 6 h old (note r5-f7).
import { describe, expect, it } from 'vitest';
import {
  DRIVE_WORDS, decodeHours, driveStatus, plannedTimeAt, snapToRoute, type CheckpointHours,
} from './drive';
import type { Checkpoint, Level, Route } from './route';

const H = 3_600_000;
const T0 = Date.parse('2026-12-12T10:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString();
const NO_MILES: Record<Level, number> = { low: 100, moderate: 0, high: 0, severe: 0, no_travel: 0 };

// Five checkpoints 25 miles and one hour apart, each in its own cell.
const CPS: Checkpoint[] = [0, 25, 50, 75, 100].map((mile, i) => ({
  mile, lat: 40, lon: -104 + mile / 50, eta: iso(T0 + i * H), tz: 'UTC', cell: i,
  gust_mph: null, wind_mph: null, rain_in_hr: null, snow_in_hr: null, level: 'low', reasons: [],
}));
const ROUTE: Route = {
  id: 'b', name: 'Route B', distance_mi: 100, drive_s: 4 * 3600, trip_s: 4 * 3600, arrival: iso(T0 + 4 * H),
  miles_by_level: NO_MILES, avg_risk: 0, flags: [],
  summary: { via: 'I-70 W', has_tolls: false, problems: {}, problem_causes: {}, traffic_delay_s: 0, incident_ids: [] },
  geometry: [[40, -104], [40, -102]], checkpoints: CPS,
};

/** cell → [level, cause] per hour, hours 0..5 from T0. */
function hours(table: Record<number, Array<[number, number]>>, n = 6): CheckpointHours {
  const data = CPS.map((_, cell) => {
    const row = table[cell] ?? [];
    const bytes: number[] = [];
    for (let h = 0; h < n; h++) bytes.push(...(row[h] ?? [0, 0]));
    return btoa(String.fromCharCode(...bytes));
  });
  return { start: '2026-12-12T10:00Z', hours: n, cells: CPS.map((c) => [c.lat, c.lon]), data };
}

const FRESH = iso(T0);
function status(ch: CheckpointHours, mile: number, now: number, forecastAt = FRESH) {
  return driveStatus(ROUTE, ch, decodeHours(ch), mile, new Date(now), forecastAt);
}

describe('driveStatus', () => {
  // Cell 2 (mile 50): High wind at hour 2 (on time), Severe rain at hour 3 (an hour late).
  const CH = hours({ 2: [[0, 0], [0, 0], [2, 1], [3, 2], [0, 0], [0, 0]] });

  it('on time: miles left, unchanged arrival, and the High checkpoint 40 miles ahead named by its cause', () => {
    const s = status(CH, 10, plannedTimeAt(ROUTE, 10));
    expect(s.milesLeft).toBe(90);
    expect(s.arrival).toBe(ROUTE.arrival);
    expect(s.alert).toEqual({ kind: 'weather', lead: 'Strong winds in 40 miles.', level: 2, milesAhead: 40 });
  });

  it('an hour late: the arrival moves and the same checkpoint is read at its new hour, so the alert changes', () => {
    const s = status(CH, 10, plannedTimeAt(ROUTE, 10) + H);
    expect(s.arrival).toBe(iso(T0 + 5 * H));
    expect(s.alert).toMatchObject({ kind: 'weather', lead: 'Heavy rain in 40 miles.', level: 3 });
  });

  it('stays quiet when nothing High or worse is within 50 miles', () => {
    expect(status(hours({ 4: [[0, 0], [0, 0], [0, 0], [0, 0], [4, 1], [0, 0]] }), 10, plannedTimeAt(ROUTE, 10)).alert).toBeNull();
  });

  it('says "Plan again" when a checkpoint ahead is re-timed past the last forecast hour', () => {
    const s = status(CH, 60, plannedTimeAt(ROUTE, 60) + 3 * H);
    expect(s.alert).toEqual({ kind: 'replan', text: DRIVE_WORDS.replan });
  });

  it('says "Plan again" at a "no forecast" byte instead of using it', () => {
    const s = status(hours({ 1: [[0, 0], [5, 0]] }), 10, plannedTimeAt(ROUTE, 10));
    expect(s.alert).toEqual({ kind: 'replan', text: DRIVE_WORDS.replan });
  });

  it('started 2 h before the planned time: the early line only, with no weather alert, while miles left still show', () => {
    const s = status(CH, 0, T0 - 2 * H);
    expect(s.alert).toEqual({ kind: 'early', text: DRIVE_WORDS.early });
    expect(s.milesLeft).toBe(100);
  });

  it('asks for a new plan once the forecast is over 6 hours old', () => {
    const s = status(CH, 10, plannedTimeAt(ROUTE, 10), iso(T0 - 7 * H));
    expect(s.alert).toEqual({ kind: 'replan', text: 'The forecast is 7 h old — plan again for current weather' });
  });
});

describe('snapToRoute', () => {
  it('puts an off-road position on the line and measures route miles along it', () => {
    const s = snapToRoute(ROUTE, -103, 40.05);
    expect(s.point[0]).toBeCloseTo(-103, 3);
    expect(s.point[1]).toBeCloseTo(40, 1);
    expect(s.mile).toBeCloseTo(50, 0);
    expect(s.offMi).toBeGreaterThan(3);
    expect(snapToRoute(ROUTE, -110, 40).mile).toBe(0);
  });
});
