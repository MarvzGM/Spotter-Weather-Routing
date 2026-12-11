// T7 route helpers (plan AC9, AC21 "one plain weather sentence"): the words and numbers every route view shares.
import { describe, expect, it } from 'vitest';
import {
  formatDuration, levelRuns, loadFact, mileAt, pointAtMile, problemsText, routeLegs, routeTags, timeVersus, trafficOf, weatherSentence,
  type Checkpoint, type Level, type Route,
} from './route';

function cp(mile: number, level: Checkpoint['level'], reasons: string[] = [], eta = '2026-12-12T14:00:00Z'): Checkpoint {
  return {
    mile, lat: 40, lon: -100 + mile / 100, eta, tz: 'UTC', cell: 0,
    gust_mph: null, wind_mph: null, rain_in_hr: null, snow_in_hr: null, level, reasons,
  };
}

const NO_MILES: Record<Level, number> = { low: 0, moderate: 0, high: 0, severe: 0, no_travel: 0 };

function route(over: Partial<Route> & { id: string }): Route {
  return {
    name: `Route ${over.id.toUpperCase()}`, distance_mi: 100, drive_s: 3600, trip_s: 3600, arrival: '2026-12-12T15:00:00Z',
    miles_by_level: { ...NO_MILES, low: 100 }, avg_risk: 0, flags: [],
    summary: { via: null, has_tolls: false, problems: {}, problem_causes: {}, traffic_delay_s: 0, incident_ids: [] },
    geometry: [[40, -100], [40, -99]], checkpoints: [cp(0, 'low'), cp(100, 'low')],
    ...over,
  };
}

describe('formatDuration', () => {
  it('says minutes under an hour, hours and minutes above', () => {
    expect(formatDuration(45 * 60)).toBe('45 min');
    expect(formatDuration(16 * 3600 + 22 * 60)).toBe('16 h 22 min');
    expect(formatDuration(3 * 3600)).toBe('3 h');
  });
  it('pads minutes in the short bubble form and never goes below zero', () => {
    expect(formatDuration(16 * 3600 + 5 * 60, true)).toBe('16 h 05');
    expect(formatDuration(-30)).toBe('0 min');
  });
});

describe('trafficOf', () => {
  const at = (delay: number) => trafficOf(route({ id: 'a', drive_s: 10_000, summary: { ...route({ id: 'x' }).summary, traffic_delay_s: delay } }));
  it('is light under 5 %, slow under 15 %, heavy from 15 %', () => {
    expect(at(499)).toBe('free');
    expect(at(500)).toBe('slow');
    expect(at(1499)).toBe('slow');
    expect(at(1500)).toBe('heavy');
  });
  it('treats a zero drive time as light traffic', () => {
    expect(trafficOf(route({ id: 'a', drive_s: 0 }))).toBe('free');
  });
});

describe('routeTags and timeVersus', () => {
  const a = route({ id: 'a', trip_s: 10_000 });
  const b = route({ id: 'b', trip_s: 8_000 });
  const c = route({ id: 'c', trip_s: 8_030 });

  it('tags the recommended route Safest and the quickest other one Fastest', () => {
    expect(routeTags([a, b, c], 'a')).toEqual({ a: 'Safest', b: 'Fastest' });
  });
  it('gives one tag when the recommended route is also the fastest', () => {
    expect(routeTags([a, b, c], 'b')).toEqual({ b: 'Safest · Fastest' });
  });
  it('tags nothing as Fastest when there is one route', () => {
    expect(routeTags([a], 'a')).toEqual({ a: 'Safest' });
  });
  it('says how much longer a route is than the fastest', () => {
    expect(timeVersus(a, [a, b, c])).toBe('33 min longer than Route B');
    expect(timeVersus(b, [a, b, c])).toBe('Fastest route');
    expect(timeVersus(c, [a, b, c])).toBe('Same time as Route B');
    expect(timeVersus(a, [a])).toBe('Fastest route');
  });
});

describe('loadFact', () => {
  it('names No Travel miles first, then Severe, else safe', () => {
    expect(loadFact(route({ id: 'a', miles_by_level: { ...NO_MILES, no_travel: 12.4, severe: 30 } }), 38000))
      .toEqual({ text: '12 mi No Travel for 38,000 lb', tone: 'bad' });
    expect(loadFact(route({ id: 'a', miles_by_level: { ...NO_MILES, severe: 30 } }), 38000))
      .toEqual({ text: '30 mi Severe for 38,000 lb', tone: 'mid' });
    expect(loadFact(route({ id: 'a' }), 38000)).toEqual({ text: 'Safe for your load', tone: 'good' });
  });
});

describe('problemsText', () => {
  const s = route({ id: 'a' }).summary;
  it('counts each kind in plain words, singular and plural', () => {
    expect(problemsText({ ...s, problems: { ROAD_WORK: 3, ACCIDENT: 1, JAM: 0 } })).toBe('3 road works · 1 crash');
    expect(problemsText({ ...s, problems: { LANE_CLOSED: 2 } })).toBe('2 lane closed');
  });
  it('says so when there are none', () => {
    expect(problemsText(s)).toBe('No road problems reported');
  });
});

describe('weatherSentence', () => {
  it('says "Clear all the way." when every checkpoint is Low', () => {
    expect(weatherSentence(route({ id: 'a' }))).toBe('Clear all the way.');
  });
  it('names the worst level, its cause and where it starts', () => {
    const r = route({ id: 'a', checkpoints: [
      cp(0, 'low'), cp(25, 'high', ['Wind gusts 40 mph'], '2026-12-12T08:25:00Z'), cp(50, 'high', ['Wind gusts 42 mph']), cp(75, 'moderate', ['Rain 0.12 in/h']), cp(100, 'low'),
    ] });
    expect(weatherSentence(r)).toBe('Mostly clear; high wind gusts from mile 25, around 08:25.');
  });
  it('says "near" for a single checkpoint at the worst level', () => {
    const r = route({ id: 'a', checkpoints: [cp(0, 'low'), cp(50, 'moderate', ['Snow 0.6 in/h'], '2026-12-12T10:00:00Z'), cp(100, 'low')] });
    expect(weatherSentence(r)).toBe('Mostly clear; moderate snow near mile 50, around 10:00.');
  });
  it('says there is no forecast when no checkpoint has one', () => {
    expect(weatherSentence(route({ id: 'a', checkpoints: [cp(0, 'no_forecast'), cp(100, 'no_forecast')] }))).toBe('No forecast for this trip yet.');
  });
});

describe('levelRuns', () => {
  it('merges neighbours of one level and its miles add up to the route distance', () => {
    const r = route({ id: 'a', distance_mi: 100, checkpoints: [cp(0, 'low'), cp(25, 'low'), cp(50, 'high'), cp(75, 'low'), cp(100, 'low')] });
    const runs = levelRuns(r);
    expect(runs.map((x) => x.level)).toEqual(['low', 'high', 'low']);
    expect(runs.map((x) => x.miles)).toEqual([37.5, 25, 37.5]);
    expect(runs.reduce((t, x) => t + x.miles, 0)).toBe(100);
  });
});

describe('routeLegs', () => {
  it('colours each stretch by its nearest checkpoint and writes [lon, lat] for the map', () => {
    // Five points one degree of longitude apart on one parallel: four equal stretches.
    const geometry: Array<[number, number]> = [[40, -104], [40, -103], [40, -102], [40, -101], [40, -100]];
    const r = route({ id: 'a', distance_mi: 200, geometry, checkpoints: [cp(0, 'low'), cp(100, 'severe'), cp(200, 'low')] });
    const legs = routeLegs(r);
    expect(legs.map((l) => l.level)).toEqual(['low', 'severe', 'low']);
    expect(legs[0]!.coords[0]).toEqual([-104, 40]);
    expect(legs[1]!.coords).toEqual([[-103, 40], [-102, 40], [-101, 40]]);
    expect(legs[2]!.coords[legs[2]!.coords.length - 1]).toEqual([-100, 40]);
  });
  it('returns one no-forecast leg when there are no checkpoints', () => {
    expect(routeLegs(route({ id: 'a', checkpoints: [] }))).toEqual([{ level: 'no_forecast', coords: [[-100, 40], [-99, 40]] }]);
  });
});

describe('mileAt and pointAtMile (the truck at the slider hour, T8)', () => {
  const r = route({
    id: 'a', distance_mi: 200, geometry: [[40, -104], [40, -103], [40, -102]],
    checkpoints: [cp(0, 'low', [], '2026-12-12T10:00:00Z'), cp(100, 'low', [], '2026-12-12T12:00:00Z'), cp(200, 'low', [], '2026-12-12T16:00:00Z')],
  });
  it('interpolates the mile between checkpoint ETAs and stays at the ends outside them', () => {
    expect(mileAt(r, '2026-12-12T09:00:00Z')).toBe(0);
    expect(mileAt(r, '2026-12-12T11:00:00Z')).toBe(50);
    expect(mileAt(r, '2026-12-12T14:00:00Z')).toBe(150);
    expect(mileAt(r, '2026-12-13T00:00:00Z')).toBe(200);
  });
  it('finds the point that far along the line, as [lon, lat]', () => {
    expect(pointAtMile(r, 0)).toEqual([-104, 40]);
    const mid = pointAtMile(r, 100);
    expect(mid[0]).toBeCloseTo(-103, 6);
    expect(mid[1]).toBeCloseTo(40, 6);
    expect(pointAtMile(r, 500)).toEqual([-102, 40]);
  });
});
