// T7 "How risk is scored" (plan S3): the dialog's table read from the server's GET /api/rules reply, worded as the
// brief writes it. RULES below is that reply for backend/routing/domain/risk.py (RulesView in routing/api/views.py).
import { describe, expect, it } from 'vitest';
import type { RiskRules } from '../../../entities/trip/api/rules';
import { cell, loadLines, tableRows } from './rulesTable';

const RULES: RiskRules = {
  wind_mph: [{ from: 25, level: 'moderate' }, { from: 35, level: 'high' }, { from: 45, level: 'severe' }, { from: 55, level: 'no_travel' }],
  rain_in_hr: [{ from: 0.1, level: 'moderate' }, { from: 0.25, level: 'high' }, { from: 0.5, level: 'severe' }, { above: 1, level: 'no_travel' }],
  snow_in_hr: [{ from: 0.5, level: 'moderate' }, { from: 1, level: 'high' }, { from: 2, level: 'severe' }, { above: 3, level: 'no_travel' }],
  load: [
    { gust_from: 45, gust_below: 55, over_lb: 30000, level: 'no_travel' },
    { gust_from: 35, gust_below: 45, over_lb: 40000, level: 'severe' },
  ],
};

describe('rules table cells', () => {
  it('words wind in whole mph, each band ending one below the next', () => {
    expect(cell('wind_mph', RULES.wind_mph, 'low')).toBe('under 25 mph');
    expect(cell('wind_mph', RULES.wind_mph, 'moderate')).toBe('25–34 mph');
    expect(cell('wind_mph', RULES.wind_mph, 'severe')).toBe('45–54 mph');
    expect(cell('wind_mph', RULES.wind_mph, 'no_travel')).toBe('55 mph or more');
  });
  it('words rain to two decimals, with No Travel strictly above the Severe top', () => {
    expect(cell('rain_in_hr', RULES.rain_in_hr, 'low')).toBe('under 0.10 in/h');
    expect(cell('rain_in_hr', RULES.rain_in_hr, 'moderate')).toBe('0.10–0.25 in/h');
    expect(cell('rain_in_hr', RULES.rain_in_hr, 'severe')).toBe('0.50–1.00 in/h');
    expect(cell('rain_in_hr', RULES.rain_in_hr, 'no_travel')).toBe('over 1.00 in/h');
  });
  it('words snow to one decimal', () => {
    expect(cell('snow_in_hr', RULES.snow_in_hr, 'moderate')).toBe('0.5–1.0 in/h');
    expect(cell('snow_in_hr', RULES.snow_in_hr, 'no_travel')).toBe('over 3.0 in/h');
  });
  it('shows a dash for a level a column does not have', () => {
    expect(cell('wind_mph', [], 'high')).toBe('—');
    expect(cell('wind_mph', [], 'low')).toBe('—');
  });
  it('builds one row per level, Low first', () => {
    const rows = tableRows(RULES);
    expect(rows.map((r) => r.word)).toEqual(['Low', 'Moderate', 'High', 'Severe', 'No Travel']);
    expect(rows[2]).toMatchObject({ wind: '35–44 mph', rain: '0.25–0.50 in/h', snow: '1.0–2.0 in/h' });
  });
});

describe('load lines', () => {
  it('states the any-load wind rule, then each weight rule', () => {
    expect(loadLines(RULES)).toEqual([
      'Gusts 55 mph or more: No Travel for any load.',
      'Gusts 45–54 mph and over 30,000 lb: No Travel.',
      'Gusts 35–44 mph and over 40,000 lb: Severe.',
    ]);
  });
});
