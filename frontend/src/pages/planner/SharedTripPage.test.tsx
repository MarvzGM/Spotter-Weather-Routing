// T8 share link with a bad field: the not-valid page, with a way to plan a new trip (the valid and passed-departure
// links re-plan through the planner and are walked end to end in frontend/e2e/trip.spec.ts, T9).
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import SharedTripPage, { NOT_VALID_WORDS } from './SharedTripPage';

const BAD = '/trip?from=Chicago%2C+IL&from_lat=41.88&from_lon=-87.63&to=Denver%2C+CO&to_lat=39.74&to_lon=-104.99'
  + '&leave=2026-12-12T08%3A00-06%3A00&load_lb=99000&interval_mi=25&hos=0';

describe('SharedTripPage', () => {
  it('shows the not-valid page for a link that breaks a rule', () => {
    render(<MemoryRouter initialEntries={[BAD]}><SharedTripPage /></MemoryRouter>);
    expect(screen.getByRole('heading').textContent).toBe('Link not valid');
    expect(document.body.textContent).toContain(NOT_VALID_WORDS);
    expect(screen.getByRole('link', { name: 'Plan a trip' }).getAttribute('href')).toBe('/');
  });

  it('shows the not-valid page for a link with a missing part', () => {
    render(<MemoryRouter initialEntries={['/trip?from=x']}><SharedTripPage /></MemoryRouter>);
    expect(document.body.textContent).toContain(NOT_VALID_WORDS);
  });
});
