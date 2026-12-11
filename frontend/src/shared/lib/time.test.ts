// The local date/time helpers behind the form (formatting utils, plan T6).
import { describe, expect, it } from 'vitest';
import { formatWhole } from './index';
import { dateValue, formatDayTime, fromLocalFields, nextWholeHour, shiftIso, timeValue, toOffsetIso } from './time';

describe('local date and time fields', () => {
  it('turn a local instant into the inputs\' values and back', () => {
    const at = new Date(2026, 11, 12, 8, 5);
    expect(dateValue(at)).toBe('2026-12-12');
    expect(timeValue(at)).toBe('08:05');
    expect(fromLocalFields('2026-12-12', '08:05')?.getTime()).toBe(at.getTime());
  });

  it('refuse empty, malformed and impossible dates', () => {
    expect(fromLocalFields('', '08:00')).toBeNull();
    expect(fromLocalFields('2026-12-12', '')).toBeNull();
    expect(fromLocalFields('2026-02-31', '08:00')).toBeNull();
    expect(fromLocalFields('2026-12-12', '25:00')).toBeNull();
    expect(fromLocalFields('12/12/2026', '08:00')).toBeNull();
  });

  it('write ISO 8601 with the local offset, which reads back as the same instant', () => {
    const at = new Date(2026, 11, 12, 8, 0);
    const iso = toOffsetIso(at);
    expect(iso).toMatch(/^2026-12-12T08:00[+-]\d{2}:\d{2}$/);
    expect(new Date(iso).getTime()).toBe(at.getTime());
  });

  it('round the default departure up to the next whole hour', () => {
    const next = nextWholeHour(new Date(2026, 11, 12, 23, 40));
    expect([next.getDate(), next.getHours(), next.getMinutes()]).toEqual([13, 0, 0]);
  });

  it('say a day and time the way the boards do', () => {
    expect(formatDayTime(new Date(2026, 11, 12, 8, 0))).toBe('Sat 12 Dec 08:00');
  });

  it('move an ISO time by whole hours, keeping its written offset', () => {
    expect(shiftIso('2026-12-12T08:00-06:00', 6)).toBe('2026-12-12T14:00-06:00');
    expect(shiftIso('2026-12-12T20:00-06:00', 6)).toBe('2026-12-13T02:00-06:00');
    expect(shiftIso('2026-12-12T08:30+05:30', 2)).toBe('2026-12-12T10:30+05:30');
    expect(shiftIso('2026-12-12T23:00Z', 2)).toBe('2026-12-13T01:00Z');
    expect(new Date(shiftIso('2026-12-12T08:00-06:00', 4)).getTime() - new Date('2026-12-12T08:00-06:00').getTime()).toBe(4 * 3_600_000);
  });

  it('write whole numbers with separators', () => {
    expect(formatWhole(38000)).toBe('38,000');
  });
});
