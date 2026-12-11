// The heat layer's picture (plan T8): one canvas over the weather grid, placed on the map by a MapLibre canvas
// source. Each cell is filled with its level's risk colour; Low is left clear (calm by default); "no forecast" is
// grey-hatched, never drawn as Low. Rows are laid out in Web-Mercator, the space MapLibre stretches the canvas in,
// so cells line up with the map at every latitude. A few canvas pixels per cell + linear resampling give soft edges.
import { byteLevel, type Heatmap, type Level } from '../../../entities/trip';

/** Canvas pixels per grid cell across (enough for the hatch to read; small enough to redraw in well under a frame). */
export const CELL_PX = 8;

const mercY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));

export interface HeatLayout {
  width: number;
  height: number;
  /** [lon, lat] corners: top-left, top-right, bottom-right, bottom-left (MapLibre's order). */
  coordinates: [[number, number], [number, number], [number, number], [number, number]];
  /** Each cell's rectangle in canvas pixels: x, y, w, h. */
  rects: Array<[number, number, number, number]>;
}

export function heatLayout(h: Pick<Heatmap, 'cells' | 'cell_deg'>): HeatLayout | null {
  if (!h.cells.length || !(h.cell_deg > 0)) return null;
  const half = h.cell_deg / 2;
  let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
  for (const [lat, lon] of h.cells) {
    west = Math.min(west, lon - half); east = Math.max(east, lon + half);
    south = Math.min(south, lat - half); north = Math.max(north, lat + half);
  }
  // One empty cell of margin all round, so the soft edge fades out inside the canvas instead of being cut at its border.
  west -= h.cell_deg; east += h.cell_deg; south -= h.cell_deg; north += h.cell_deg;
  north = Math.min(north, 85); south = Math.max(south, -85);
  const cols = Math.round((east - west) / h.cell_deg);
  const width = cols * CELL_PX;
  const yN = mercY(north), yS = mercY(south);
  const spanX = ((east - west) * Math.PI) / 180;
  const height = Math.max(1, Math.round((width * (yN - yS)) / spanX));
  const x = (lon: number) => ((lon - west) / (east - west)) * width;
  const y = (lat: number) => ((yN - mercY(lat)) / (yN - yS)) * height;
  const rects = h.cells.map(([lat, lon]): [number, number, number, number] => {
    const x0 = Math.round(x(lon - half)), x1 = Math.round(x(lon + half));
    const y0 = Math.round(y(lat + half)), y1 = Math.round(y(lat - half));
    return [x0, y0, x1 - x0, y1 - y0];
  });
  return { width, height, coordinates: [[west, north], [east, north], [east, south], [west, south]], rects };
}

export interface HeatPaint {
  color: (level: Level) => string;
}

/** A small diagonal-stripe tile for "no forecast" cells. */
export function hatchTile(color: string): HTMLCanvasElement {
  const tile = document.createElement('canvas');
  tile.width = CELL_PX; tile.height = CELL_PX;
  const c = tile.getContext('2d');
  if (c) {
    c.strokeStyle = color; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, CELL_PX); c.lineTo(CELL_PX, 0); c.stroke();
  }
  return tile;
}

/** The colour pass is painted this many times smaller, then scaled up smoothly: soft edges, no blur filter needed. */
export const SOFTEN = CELL_PX;

/**
 * Paint one frame. Cells above Low are filled on the small `soft` canvas and scaled up onto `ctx` (bilinear, so
 * neighbouring cells blend like the board's soft patches); "no forecast" cells are hatched crisp on top so they read
 * clearly. Low cells stay clear.
 */
export function drawFrame(
  ctx: CanvasRenderingContext2D, soft: CanvasRenderingContext2D, layout: HeatLayout, frame: Uint8Array,
  paint: HeatPaint, hatch: CanvasPattern | null,
): void {
  const sw = soft.canvas.width, sh = soft.canvas.height;
  soft.clearRect(0, 0, sw, sh);
  ctx.clearRect(0, 0, layout.width, layout.height);
  const missing: number[] = [];
  for (let i = 0; i < layout.rects.length; i++) {
    const level = byteLevel(frame[i] ?? 255);
    if (level === 'low') continue;
    if (level === 'no_forecast') { missing.push(i); continue; }
    const [x, y, w, hgt] = layout.rects[i]!;
    soft.fillStyle = paint.color(level);
    soft.fillRect(x / SOFTEN, y / SOFTEN, Math.max(1, w / SOFTEN), Math.max(1, hgt / SOFTEN));
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(soft.canvas, 0, 0, sw, sh, 0, 0, layout.width, layout.height);
  if (hatch) {
    ctx.fillStyle = hatch;
    for (const i of missing) { const [x, y, w, hgt] = layout.rects[i]!; ctx.fillRect(x, y, w, hgt); }
  }
}
