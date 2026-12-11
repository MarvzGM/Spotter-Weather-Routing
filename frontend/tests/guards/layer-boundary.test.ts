// The FSD boundary check over the real code, then fed ways to pass it without doing the real work — each cheat
// must be caught (ported from the Parking App's guard test).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { layerProblems } from './layerBoundary';

function sourceFiles(root: string, folder: string): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (d: string) => {
    for (const name of readdirSync(join(root, d))) {
      const p = `${d}/${name}`;
      if (statSync(join(root, p)).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.set(p, readFileSync(join(root, p), 'utf8'));
    }
  };
  walk(folder);
  return out;
}

const files = (o: Record<string, string>) => new Map(Object.entries(o));

describe('the FSD boundaries in src/', () => {
  it('hold over the real code', () => {
    expect(layerProblems(sourceFiles(process.cwd(), 'src'))).toEqual([]);
  });
});

describe('imports point down only — cheats refused', () => {
  it('an entity importing a feature', () => {
    expect(layerProblems(files({
      'src/entities/trip/model/trip.ts': "import { x } from '../../../features/plan-trip/model/plan';",
      'src/features/plan-trip/model/plan.ts': 'export const x = 1;',
    })).some((p) => p.includes('up a layer'))).toBe(true);
  });
  it('shared importing a widget through the @/ alias', () => {
    expect(layerProblems(files({
      'src/shared/lib/format.ts': "import { Map } from '@/widgets/route-map';",
      'src/widgets/route-map/index.ts': 'export const Map = 1;',
    })).some((p) => p.includes('up a layer'))).toBe(true);
  });
});

describe('a piece never reaches a server call — cheats refused', () => {
  it('a direct import of an api segment', () => {
    expect(layerProblems(files({
      'src/entities/place/ui/PlaceRow.tsx': "import { readPlaces } from '../api/readPlaces';",
      'src/entities/place/api/readPlaces.ts': 'export const readPlaces = 1;',
    }))).toHaveLength(1);
  });
  it('through a barrel that re-exports the api segment', () => {
    expect(layerProblems(files({
      'src/shared/ui/Stat.tsx': "import { client } from '../index';",
      'src/shared/index.ts': "export * from './api/index';",
      'src/shared/api/index.ts': "export { client } from './client';",
      'src/shared/api/client.ts': 'export const client = 1;',
    })).some((p) => p.includes('server call'))).toBe(true);
  });
  it('by a dynamic import()', () => {
    expect(layerProblems(files({
      'src/shared/ui/Chart.tsx': "const api = () => import('../api/client');",
      'src/shared/api/client.ts': 'export const client = 1;',
    }))).toHaveLength(1);
  });
});

describe('slices of one layer never import each other — cheats refused', () => {
  it('a direct sideways import', () => {
    expect(layerProblems(files({
      'src/features/plan-trip/ui/PlanButton.tsx': "import { Pick } from '../../pick-place/ui/Pick';",
      'src/features/pick-place/ui/Pick.tsx': 'export const Pick = 1;',
    }))).toHaveLength(1);
  });
  it('by a re-export from the importing slice\'s own index', () => {
    expect(layerProblems(files({
      'src/widgets/route-map/index.ts': "export * from '../risk-heatmap/ui/Layer';",
      'src/widgets/risk-heatmap/ui/Layer.tsx': 'export const Layer = 1;',
    }))).toHaveLength(1);
  });
});

describe('shared names no business thing — cheats refused', () => {
  it('a camelCase name holding the word', () => {
    expect(layerProblems(files({ 'src/shared/ui/Card.tsx': 'export const tripCard = 1;' }))).toHaveLength(1);
  });
  it('the word in a string', () => {
    expect(layerProblems(files({ 'src/shared/lib/format.ts': "export const label = 'checkpoint';" }))).toHaveLength(1);
  });
  it('the word as the file name', () => {
    expect(layerProblems(files({ 'src/shared/ui/RiskBadge.tsx': 'export const Badge = 1;' }))).toHaveLength(1);
  });
});
