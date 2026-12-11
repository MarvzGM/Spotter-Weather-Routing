// T8 slider: a move is applied on the next animation frame (the input handler only records it), play steps one hour
// per PLAY_STEP_MS and stops at +48 h, and the label reads "Fri 16:00 (+8 h)".
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PLAY_STEP_MS, TimeSlider } from './TimeSlider';

const HEAT = { start: '2026-12-11T08:00Z' };
let frames: Array<FrameRequestCallback>;
let clock: number;

beforeEach(() => {
  frames = [];
  clock = 0;
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { frames.push(cb); return frames.length; });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function runFrame(at: number) {
  clock = at;
  const due = frames; frames = [];
  act(() => { due.forEach((cb) => cb(at)); });
}

describe('TimeSlider', () => {
  it('applies a drag on the next frame, once, however many input events came first', () => {
    const onHour = vi.fn();
    render(<TimeSlider heatmap={HEAT} hour={0} onHour={onHour} />);
    const range = screen.getByRole('slider', { name: 'Hours after departure' });
    fireEvent.change(range, { target: { value: '5' } });
    fireEvent.change(range, { target: { value: '8' } });
    expect(onHour).not.toHaveBeenCalled();
    expect(frames).toHaveLength(1);
    runFrame(16);
    expect(onHour).toHaveBeenCalledTimes(1);
    expect(onHour).toHaveBeenCalledWith(8);
  });

  it('plays one hour per step and stops at +48 h', () => {
    let hour = 46;
    const onHour = vi.fn((h: number) => { hour = h; });
    const { rerender } = render(<TimeSlider heatmap={HEAT} hour={hour} onHour={onHour} />);
    fireEvent.click(screen.getByRole('button', { name: 'Play weather over time' }));
    runFrame(PLAY_STEP_MS - 1);
    expect(onHour).not.toHaveBeenCalled();
    runFrame(PLAY_STEP_MS);
    expect(hour).toBe(47);
    rerender(<TimeSlider heatmap={HEAT} hour={hour} onHour={onHour} />);
    runFrame(PLAY_STEP_MS * 2);
    expect(hour).toBe(48);
    rerender(<TimeSlider heatmap={HEAT} hour={hour} onHour={onHour} />);
    expect(screen.getByRole('button', { name: 'Play weather over time' })).toBeTruthy();
    expect(frames).toHaveLength(0);
  });

  it('labels the hour like the board', () => {
    render(<TimeSlider heatmap={HEAT} hour={8} onHour={() => {}} />);
    const label = document.querySelector('[data-part="hour-label"]')!.textContent!;
    expect(label).toMatch(/^[A-Z][a-z]{2} \d{2}:00 \(\+8 h\)$/);
    expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toBe(label);
  });
});
