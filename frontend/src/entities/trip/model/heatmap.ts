// The 0–48 h weather frames (plan T5/T8) as POST /api/trips returns them: every cell of the one weather grid, one
// level byte per cell per hour from the departure's hour (0–4 = Low … No Travel, 5 = no forecast). Decoded once per
// plan, so moving the slider never fetches or decodes again.
import { LEVELS, localDayTime, type Level } from './route';

export interface Heatmap {
  cell_deg: number;
  /** [lat, lon] of each cell's centre. */
  cells: Array<[number, number]>;
  /** UTC hour of frame 0 ("2026-12-12T14:00Z"). */
  start: string;
  hours: number;
  /** base64, one byte per cell. */
  frames: string[];
}

export const NO_FORECAST_BYTE = 5;
export const LAST_HOUR = 48;

/** Each frame as bytes (one per cell); a frame of the wrong length is treated as all "no forecast". */
export function decodeFrames(h: Heatmap): Uint8Array[] {
  return h.frames.map((b64) => {
    const raw = atob(b64);
    if (raw.length !== h.cells.length) return new Uint8Array(h.cells.length).fill(NO_FORECAST_BYTE);
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  });
}

/** The level a byte stands for; anything outside 0–4 is "no forecast" (never shown as Low). */
export function byteLevel(b: number): Level | 'no_forecast' {
  return b >= 0 && b < LEVELS.length ? LEVELS[b]! : 'no_forecast';
}

/** The UTC instant of frame `k` (ISO). */
export function frameTime(h: Pick<Heatmap, 'start'>, k: number): string {
  return new Date(Date.parse(h.start) + k * 3_600_000).toISOString();
}

/** "Fri 16:00 (+8 h)" in the browser's zone — the slider's label. */
export function hourLabel(h: Pick<Heatmap, 'start'>, k: number, tz?: string): string {
  return `${localDayTime(frameTime(h, k), tz)} (+${k} h)`;
}
