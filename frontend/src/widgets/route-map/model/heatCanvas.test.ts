// T8 heat picture: the canvas covers the grid with one empty cell of margin, rows follow Web-Mercator (so a cell
// further north is taller), Low stays clear, and "no forecast" is hatched — never painted as Low.
import { describe, expect, it, vi } from 'vitest';
import { CELL_PX, drawFrame, heatLayout } from './heatCanvas';

const GRID = { cell_deg: 1, cells: [[30, -100], [30, -99], [60, -100]] as Array<[number, number]> };

describe('heatLayout', () => {
  const layout = heatLayout(GRID)!;
  it('covers the cells plus one cell of margin, in MapLibre corner order', () => {
    expect(layout.coordinates).toEqual([[-101.5, 61.5], [-97.5, 61.5], [-97.5, 28.5], [-101.5, 28.5]]);
    expect(layout.width).toBe(4 * CELL_PX);
    expect(layout.rects).toHaveLength(3);
  });
  it('lays rows out in Web-Mercator: a cell at 60° is about twice as tall as one at 30°', () => {
    const h30 = layout.rects[0]![3], h60 = layout.rects[2]![3];
    expect(h60 / h30).toBeGreaterThan(1.6);
    expect(h60 / h30).toBeLessThan(2.4);
    expect(layout.rects[0]![1]).toBeGreaterThan(layout.rects[2]![1]); // south sits lower on the canvas
  });
  it('returns null for an empty grid', () => {
    expect(heatLayout({ cell_deg: 0.5, cells: [] })).toBeNull();
  });
});

function fakeCtx(width: number, height: number) {
  const fills: Array<{ style: unknown; rect: number[] }> = [];
  const ctx = {
    canvas: { width, height }, fillStyle: '' as unknown, imageSmoothingEnabled: false, imageSmoothingQuality: 'low',
    clearRect: vi.fn(), drawImage: vi.fn(),
    fillRect(x: number, y: number, w: number, h: number) { fills.push({ style: ctx.fillStyle, rect: [x, y, w, h] }); },
  };
  return { ctx, fills };
}

describe('drawFrame', () => {
  it('leaves Low clear, paints levels on the soft canvas, and hatches "no forecast" crisp on top', () => {
    const layout = heatLayout(GRID)!;
    const main = fakeCtx(layout.width, layout.height);
    const soft = fakeCtx(Math.ceil(layout.width / CELL_PX), Math.ceil(layout.height / CELL_PX));
    const hatch = { hatch: true } as unknown as CanvasPattern;
    drawFrame(main.ctx as unknown as CanvasRenderingContext2D, soft.ctx as unknown as CanvasRenderingContext2D, layout,
      Uint8Array.from([0, 3, 5]), { color: (l) => `colour-${l}` }, hatch);
    expect(soft.fills.map((f) => f.style)).toEqual(['colour-severe']);
    expect(main.ctx.drawImage).toHaveBeenCalledOnce();
    expect(main.fills).toEqual([{ style: hatch, rect: layout.rects[2] }]);
  });
});
