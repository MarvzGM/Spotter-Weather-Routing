// T8 (unit half of AC9's heatmap): frames decode once into bytes, every byte maps to a level (5 and anything unknown
// is "no forecast", never Low), and the slider label reads "Fri 16:00 (+8 h)".
import { describe, expect, it } from 'vitest';
import { byteLevel, decodeFrames, frameTime, hourLabel, type Heatmap } from './heatmap';

const b64 = (bytes: number[]) => btoa(String.fromCharCode(...bytes));

const HEAT: Heatmap = {
  cell_deg: 0.5, cells: [[40, -100], [40, -99.5], [40.5, -100]], start: '2026-12-11T08:00Z', hours: 2,
  frames: [b64([0, 1, 5]), b64([2, 3, 4])],
};

describe('heatmap frames', () => {
  it('decode to one byte per cell per hour', () => {
    expect(decodeFrames(HEAT).map((f) => [...f])).toEqual([[0, 1, 5], [2, 3, 4]]);
  });
  it('treat a frame of the wrong length as all "no forecast"', () => {
    expect([...decodeFrames({ ...HEAT, frames: [b64([0, 1])] })[0]!]).toEqual([5, 5, 5]);
  });
  it('map bytes to levels, with 5 and unknown values as "no forecast"', () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(byteLevel)).toEqual(['low', 'moderate', 'high', 'severe', 'no_travel', 'no_forecast', 'no_forecast']);
  });
  it('time each frame from the start hour and label it like the board', () => {
    expect(frameTime(HEAT, 8)).toBe('2026-12-11T16:00:00.000Z');
    expect(hourLabel(HEAT, 8, 'UTC')).toBe('Fri 16:00 (+8 h)');
    expect(hourLabel(HEAT, 48, 'UTC')).toBe('Sun 08:00 (+48 h)');
  });
});
