// T7 (unit half of AC9/AC21): the answer card and the compare panel from a small plan reply — recommended route
// with its via road and weather sentence, the all-No-Travel banner, the leave-later tip, Share copying a /trip?… link
// with "Link copied", and the compare panel's cards and fewer-than-3 reason.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Checkpoint, Level, PlanReply, Route } from '../../../entities/trip';
import { RouteCompare, fewerRoutesReason } from '../../route-compare';
import { AnswerCard } from './AnswerCard';

const NO_MILES: Record<Level, number> = { low: 0, moderate: 0, high: 0, severe: 0, no_travel: 0 };

function cp(mile: number, level: Checkpoint['level'], reasons: string[] = []): Checkpoint {
  return {
    mile, lat: 41, lon: -90 + mile / 100, eta: '2026-12-12T14:00:00Z', tz: 'UTC', cell: 0,
    gust_mph: null, wind_mph: null, rain_in_hr: null, snow_in_hr: null, level, reasons,
  };
}

function route(id: string, over: Partial<Route> = {}): Route {
  return {
    id, name: `Route ${id.toUpperCase()}`, distance_mi: 100, drive_s: 7200, trip_s: 7200, arrival: '2026-12-12T16:00:00Z',
    miles_by_level: { ...NO_MILES, low: 100 }, avg_risk: 0, flags: [],
    summary: { via: 'I-80', has_tolls: false, problems: {}, problem_causes: {}, traffic_delay_s: 0, incident_ids: [] },
    geometry: [[41, -90], [41, -89]], checkpoints: [cp(0, 'low'), cp(100, 'low')],
    ...over,
  };
}

function reply(over: Partial<PlanReply> = {}): PlanReply {
  return {
    inputs: {
      origin: { label: 'Chicago, IL', lat: 41.88, lon: -87.63 },
      destination: { label: 'Denver, CO', lat: 39.74, lon: -104.99 },
      departure: '2026-12-12T08:00-06:00', load_lb: 38000, interval_mi: 25, hos: true,
    },
    routes: [route('a', { summary: { ...route('a').summary, has_tolls: true } }), route('b', { trip_s: 6000 }), route('c', { trip_s: 9000 })],
    recommended_id: 'a', reason: 'fewer_high_miles', all_no_travel: false, advisor: null,
    checkpoint_hours: { start: '2026-12-12T14:00:00Z', hours: 0, cells: [], data: [] },
    heatmap: { cell_deg: 0.25, cells: [], start: '2026-12-12T14:00:00Z', hours: 0, frames: [] },
    notes: [], planned_at: '2026-12-12T13:55:00Z', forecast_at: '2026-12-12T13:50:00Z',
    ...over,
  } as PlanReply;
}

afterEach(() => { vi.restoreAllMocks(); });

describe('AnswerCard', () => {
  it('shows the recommended route, its via road, the weather sentence and the facts', () => {
    render(<AnswerCard reply={reply()} routeId="a" onCompare={() => {}} onUseLater={() => {}} />);
    const card = screen.getByRole('region', { name: 'Answer' });
    expect(within(card).getByRole('heading')?.textContent).toContain('Take Route A, via I-80');
    expect(card?.textContent).toContain('Recommended · fewest High-risk miles');
    expect(card?.textContent).toContain('Clear all the way.');
    expect(card?.textContent).toContain('Safe for your load');
    expect(card?.textContent).toContain('20 min longer than Route B');
    expect(card?.textContent).toContain('Has tolls');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(card.querySelector('[data-part="start"]')).toBeNull();
  });

  it('says "Your pick" for a route the driver chose', () => {
    render(<AnswerCard reply={reply()} routeId="b" onCompare={() => {}} onUseLater={() => {}} />);
    expect(screen.getByRole('heading')?.textContent).toContain('Route B, via I-80');
    expect(screen.getByRole('region', { name: 'Answer' })?.textContent).toContain('Your pick');
  });

  it('puts a stop banner first when every route has a No Travel stretch', () => {
    const nt = { ...NO_MILES, low: 60, no_travel: 40 };
    const r = reply({ all_no_travel: true, routes: [route('a', { miles_by_level: nt }), route('b', { miles_by_level: nt })] });
    render(<AnswerCard reply={r} routeId="a" onCompare={() => {}} onUseLater={() => {}} />);
    expect(document.querySelector('[data-part="all-no-travel"]')?.textContent).toContain('Every route has a No Travel stretch for 38,000 lb. Route A is the least risky.');
    expect(screen.getByRole('region', { name: 'Answer' })?.textContent).toContain('40 mi No Travel for 38,000 lb');
  });

  it('offers a later start and re-plans with it, keeping the departure offset', () => {
    const onUseLater = vi.fn();
    render(<AnswerCard reply={reply({ advisor: { offset_h: 4, level: 'moderate', miles_avoided: 120 } })} routeId="a"
      onCompare={() => {}} onUseLater={onUseLater} />);
    const tip = document.querySelector('[data-part="leave-later"]')!;
    expect(tip?.textContent).toContain('Leave 4 h later');
    expect(tip?.textContent).toContain('avoids 120 High-or-worse miles');
    fireEvent.click(within(tip as HTMLElement).getByRole('button'));
    expect(onUseLater).toHaveBeenCalledWith('2026-12-12T12:00-06:00');
  });

  it('Share copies a /trip?… link that carries the inputs and says "Link copied"', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<AnswerCard reply={reply()} routeId="a" onCompare={() => {}} onUseLater={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /Share/ }));
    await waitFor(() => expect(screen.getByRole('status')?.textContent).toContain('Link copied'));
    const url = new URL(writeText.mock.calls[0]![0] as string);
    expect(url.pathname).toBe('/trip');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      from: 'Chicago, IL', from_lat: '41.88', from_lon: '-87.63', to: 'Denver, CO', to_lat: '39.74', to_lon: '-104.99',
      leave: '2026-12-12T08:00-06:00', load_lb: '38000', interval_mi: '25', hos: '1',
    });
  });

  it('Compare routes calls back', () => {
    const onCompare = vi.fn();
    render(<AnswerCard reply={reply()} routeId="a" onCompare={onCompare} onUseLater={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Compare routes' }));
    expect(onCompare).toHaveBeenCalledOnce();
  });
});

describe('RouteCompare', () => {
  it('shows one card per route and selects the tapped one', () => {
    const onSelect = vi.fn();
    render(<RouteCompare reply={reply()} selectedId="a" onSelect={onSelect} onBack={() => {}} />);
    const panel = screen.getByRole('region', { name: 'Compare routes' });
    expect(panel?.textContent).toContain('3 truck routes · tap one to show it');
    expect(panel.querySelector('[data-part="fewer-routes"]')).toBeNull();
    expect(within(panel).getAllByRole('group').map((g) => g.getAttribute('aria-label'))).toEqual(['Route A', 'Route B', 'Route C']);
    const b = within(panel).getByRole('group', { name: 'Route B' });
    expect(b.textContent).toContain('Fastest');
    fireEvent.click(b.querySelector('.trip-card-pick')!);
    expect(onSelect).toHaveBeenCalledWith('b');
  });

  it('says why there are fewer than 3 routes', () => {
    const two = reply({ routes: [route('a'), route('b')] });
    expect(fewerRoutesReason(two)).toBe('Only two truck routes exist between these places.');
    expect(fewerRoutesReason(reply({ routes: [route('a')] }))).toBe('Only one truck route exists between these places.');
    expect(fewerRoutesReason(reply({ routes: [route('a')], notes: [
      { code: 'grid_coarsened', message: 'Weather grid widened.' }, { code: 'route_dropped', message: 'One route crossed a closed pass.' },
    ] }))).toBe('One route crossed a closed pass.');
    expect(fewerRoutesReason(reply())).toBeNull();
    render(<RouteCompare reply={two} selectedId="a" onSelect={() => {}} onBack={() => {}} />);
    expect(screen.getByRole('region', { name: 'Compare routes' })?.textContent).toContain('2 truck routes');
    expect(document.querySelector('[data-part="fewer-routes"]')?.textContent).toContain('Only two truck routes exist');
  });
});
