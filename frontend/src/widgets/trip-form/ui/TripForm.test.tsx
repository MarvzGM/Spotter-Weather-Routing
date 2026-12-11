// AC10 + AC23 (unit half): the trip form against a fake server — maps-style suggestions after 3 letters, picking
// fills the field, "No places found in the US", errors shown on Plan (not while typing), a server field error shown
// on its field, Retry on a busy service, and one POST however many times Plan is tapped.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { configureApi } from '../../../shared/api';
import { TripForm } from './TripForm';

const PLACES: Record<string, unknown[]> = {
  chi: [
    { label: 'Chicago, IL', name: 'Chicago', address: 'Chicago, IL', kind: 'city', lat: 41.88, lon: -87.63 },
    { label: '233 S Wacker Dr, Chicago, IL 60606', name: 'Willis Tower', address: '233 S Wacker Dr, Chicago, IL 60606', kind: 'place', lat: 41.8789, lon: -87.6359 },
  ],
  den: [{ label: 'Denver, CO', name: 'Denver', address: 'Denver, CO', kind: 'city', lat: 39.74, lon: -104.99 }],
  zzz: [],
};

type Reply = { status: number; body: unknown; hold?: Promise<void> };
let planReplies: Reply[];
let calls: { url: string; method: string; body?: unknown }[];

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'X-Request-Id': 'ab12cd34ef56' } });
}

beforeEach(() => {
  planReplies = [];
  calls = [];
  configureApi({
    retryDelaysMs: [],
    fetchImpl: async (input, init) => {
      const url = String(input);
      calls.push({ url, method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (url.startsWith('/api/geocode')) {
        const q = new URL(url, 'http://x').searchParams.get('q')!.toLowerCase().slice(0, 3);
        return json(200, PLACES[q] ?? []);
      }
      const next = planReplies.shift() ?? { status: 200, body: { inputs: {}, routes: [{}, {}, {}] } };
      if (next.hold) await next.hold;
      return json(next.status, next.body);
    },
  });
});

afterEach(() => { configureApi({}); });

const NOW = () => new Date('2026-12-12T14:00:00Z');

async function pick(label: string, typed: string, optionName: RegExp) {
  const user = userEvent.setup();
  const input = screen.getByLabelText(label);
  await user.click(input);
  await user.type(input, typed);
  const list = await screen.findByRole('listbox', { name: 'Suggested places' }, { timeout: 2000 });
  await user.click(within(list).getByRole('option', { name: optionName }));
  return input as HTMLInputElement;
}

describe('place suggestions', () => {
  it('ask nothing under 3 letters, then show maps-style rows with the typed letters bold; a pick fills the field', async () => {
    render(<TripForm onPlanned={vi.fn()} now={NOW} />);
    const user = userEvent.setup();
    const from = screen.getByLabelText('From');
    await user.click(from);
    await user.type(from, 'Ch');
    await new Promise((r) => setTimeout(r, 700));
    expect(calls.filter((c) => c.url.startsWith('/api/geocode'))).toHaveLength(0);

    await user.type(from, 'i');
    const list = await screen.findByRole('listbox', { name: 'Suggested places' }, { timeout: 2000 });
    const rows = within(list).getAllByRole('option');
    expect(rows).toHaveLength(2);
    expect(rows[0]!.querySelector('b')?.textContent).toBe('Chi');
    expect(rows[0]!.querySelector('[data-icon="city"]')).not.toBeNull();
    expect(rows[1]!.querySelector('[data-icon="pin"]')).not.toBeNull();
    expect(rows[1]!.textContent).toContain('233 S Wacker Dr');
    expect(calls.filter((c) => c.url.startsWith('/api/geocode'))).toHaveLength(1); // one search after the pause

    await user.click(rows[0]!);
    expect((from as HTMLInputElement).value).toBe('Chicago, IL');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('say "No places found in the US" for no match', async () => {
    render(<TripForm onPlanned={vi.fn()} now={NOW} />);
    const user = userEvent.setup();
    const to = screen.getByLabelText('To');
    await user.click(to);
    await user.type(to, 'Zzzq');
    expect(await screen.findByText('No places found in the US. Check the spelling.', undefined, { timeout: 2000 })).toBeTruthy();
  });
});

describe('planning', () => {
  it('shows no error while typing, every missing rule on Plan, and sends nothing', async () => {
    render(<TripForm onPlanned={vi.fn()} now={NOW} />);
    const load = screen.getByLabelText('Load weight (lb)');
    fireEvent.change(load, { target: { value: '120000' } });
    expect(screen.queryByText('Load must be 1,000–80,000 lb.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Plan trip' }));
    expect(await screen.findByText('Pick a start from the list.')).toBeTruthy();
    expect(screen.getByText('Pick a destination from the list.')).toBeTruthy();
    expect(screen.getByText('Load must be 1,000–80,000 lb.')).toBeTruthy();
    expect(load.getAttribute('aria-invalid')).toBe('true');
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0);
  });

  it('keeps the Plan button still when leaving a field by pressing Plan (no blur error moves it mid-click)', async () => {
    render(<TripForm onPlanned={vi.fn()} now={NOW} />);
    const load = screen.getByLabelText('Load weight (lb)');
    const plan = screen.getByRole('button', { name: 'Plan trip' });
    fireEvent.change(load, { target: { value: '99000' } });
    fireEvent.pointerDown(plan);
    fireEvent.blur(load);
    expect(screen.queryByText('Load must be 1,000–80,000 lb.')).toBeNull();
    fireEvent.pointerUp(plan);
    fireEvent.click(plan);
    expect(await screen.findByText('Pick a start from the list.')).toBeTruthy();
    expect(screen.getByText('Load must be 1,000–80,000 lb.')).toBeTruthy();
    // Leaving the field any other way still shows its error at once.
    fireEvent.change(load, { target: { value: '500' } });
    fireEvent.blur(load);
    expect(screen.getByText('Load must be 1,000–80,000 lb.')).toBeTruthy();
  });

  it('refuses the same place as start and destination, in the form', async () => {
    render(<TripForm onPlanned={vi.fn()} now={NOW} />);
    await pick('From', 'Chi', /^Chicago/);
    await pick('To', 'Chi', /^Chicago/);
    fireEvent.click(screen.getByRole('button', { name: 'Plan trip' }));
    expect(await screen.findByText('Pick a destination at least 1 mile from the start.')).toBeTruthy();
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0);
  }, 10_000);

  it('sends one request with the picked points, offset time and whole pounds, however many taps', async () => {
    let release!: () => void;
    planReplies.push({ status: 200, body: { inputs: {}, routes: [{}, {}] }, hold: new Promise((r) => { release = r; }) });
    const onPlanned = vi.fn();
    render(<TripForm onPlanned={onPlanned} now={NOW} />);
    await pick('From', 'Chi', /^Chicago/);
    await pick('To', 'Den', /Denver/);
    const plan = screen.getByRole('button', { name: 'Plan trip' });
    fireEvent.click(plan);
    await screen.findByText(/Finding truck routes/);
    fireEvent.click(screen.getByRole('button', { name: 'Planning…' }));
    fireEvent.click(screen.getByRole('button', { name: 'Planning…' }));
    await act(async () => { release(); });
    await waitFor(() => expect(onPlanned).toHaveBeenCalledTimes(1));
    const posts = calls.filter((c) => c.method === 'POST');
    expect(posts).toHaveLength(1);
    expect(posts[0]!.body).toMatchObject({
      origin: { label: 'Chicago, IL', lat: 41.88, lon: -87.63 },
      destination: { label: 'Denver, CO', lat: 39.74, lon: -104.99 },
      load_lb: 38000, interval_mi: 25, hos: false,
    });
    expect((posts[0]!.body as { departure: string }).departure).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}[+-]\d{2}:\d{2}$/);
  }, 10_000);

  it('shows a server field error on its field, without Retry', async () => {
    planReplies.push({ status: 400, body: { code: 'no_route', message: 'No truck route between these places.', fields: { destination: ['No truck route between these places.'] }, request_id: 'ab12cd34ef56' } });
    render(<TripForm onPlanned={vi.fn()} now={NOW} />);
    await pick('From', 'Chi', /^Chicago/);
    await pick('To', 'Den', /Denver/);
    fireEvent.click(screen.getByRole('button', { name: 'Plan trip' }));
    const errors = await screen.findAllByText('No truck route between these places.', { exact: false });
    expect(errors.length).toBeGreaterThanOrEqual(1);
    expect(screen.getByLabelText('To').getAttribute('aria-invalid')).toBe('true');
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
  }, 10_000);

  it('offers Retry when the service is busy, and the retry plans', async () => {
    planReplies.push({ status: 503, body: { code: 'provider_busy', message: 'Weather service is busy — try again in a minute.', retry_after: 60, request_id: 'ab12cd34ef56' } });
    const onPlanned = vi.fn();
    render(<TripForm onPlanned={onPlanned} now={NOW} />);
    await pick('From', 'Chi', /^Chicago/);
    await pick('To', 'Den', /Denver/);
    fireEvent.click(screen.getByRole('button', { name: 'Plan trip' }));
    const alert = await screen.findByText(/Weather service is busy — try again in a minute\. \(ref ab12cd34\)/);
    expect(alert).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(onPlanned).toHaveBeenCalledTimes(1));
  }, 10_000);

  it('plans at once from given inputs when asked (a reloaded planner URL)', async () => {
    const onPlanned = vi.fn();
    render(<TripForm now={NOW} autoPlan onPlanned={onPlanned} initial={{
      origin: { label: 'Chicago, IL', lat: 41.88, lon: -87.63 }, destination: { label: 'Denver, CO', lat: 39.74, lon: -104.99 },
      departure: '2026-12-12T15:00:00Z', load_lb: 40_000, interval_mi: 50, hos: true,
    }} />);
    await waitFor(() => expect(onPlanned).toHaveBeenCalledTimes(1));
    expect((screen.getByLabelText('From') as HTMLInputElement).value).toBe('Chicago, IL');
    expect((screen.getByLabelText('Load weight (lb)') as HTMLInputElement).value).toBe('40,000');
    expect(screen.getByRole('switch', { name: 'Include driver breaks (HOS)' }).getAttribute('aria-checked')).toBe('true');
  });
});
