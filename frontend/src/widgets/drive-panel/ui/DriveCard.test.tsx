// T8b drive card (part 9): the route line, miles left + arrival, the calm alert, Plan again on the early / replan
// lines, End, and "Finding where you are…" before the first position.
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DRIVE_WORDS, type Route } from '../../../entities/trip';
import { DriveCard } from './DriveCard';

const ROUTE = {
  id: 'b', name: 'Route B', distance_mi: 1000, arrival: '2026-12-13T00:22:00Z',
  summary: { via: 'I-70 W' }, checkpoints: [{ tz: 'UTC' }],
} as unknown as Route;

describe('DriveCard', () => {
  it('shows where things stand and a weather alert', () => {
    render(<DriveCard route={ROUTE} onEnd={() => {}} onPlanAgain={() => {}}
      status={{ milesLeft: 412, arrival: '2026-12-13T00:22:00Z', alert: { kind: 'weather', lead: 'Strong winds in 40 miles.', level: 2, milesAhead: 40 } }} />);
    const card = screen.getByRole('region', { name: 'Driving' });
    expect(card.textContent).toContain('Driving Route B, via I-70 W');
    expect(screen.getByRole('heading').textContent).toBe('412 mi left · arrive Sun 00:22');
    expect(card.textContent).toContain('Strong winds in 40 miles. Stop at the next rest area.');
    expect(screen.queryByRole('button', { name: /Plan again/ })).toBeNull();
  });

  it('offers Plan again on the early-start line and ends the drive', () => {
    const onPlanAgain = vi.fn(), onEnd = vi.fn();
    render(<DriveCard route={ROUTE} onEnd={onEnd} onPlanAgain={onPlanAgain}
      status={{ milesLeft: 1000, arrival: '2026-12-13T00:22:00Z', alert: { kind: 'early', text: DRIVE_WORDS.early } }} />);
    expect(screen.getByRole('region', { name: 'Driving' }).textContent).toContain(DRIVE_WORDS.early);
    fireEvent.click(screen.getByRole('button', { name: /Plan again/ }));
    fireEvent.click(screen.getByRole('button', { name: 'End' }));
    expect(onPlanAgain).toHaveBeenCalledOnce();
    expect(onEnd).toHaveBeenCalledOnce();
  });

  it('says it is finding the driver before the first position', () => {
    render(<DriveCard route={ROUTE} status={null} onEnd={() => {}} onPlanAgain={() => {}} />);
    expect(screen.getByRole('heading').textContent).toBe('Finding where you are…');
  });
});
