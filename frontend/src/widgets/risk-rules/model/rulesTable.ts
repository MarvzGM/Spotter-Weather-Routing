// Turns the server's bands into the dialog's table rows: "under 25 mph", "25–34 mph", "55 mph or more", "over 1.00 in/h".
import { useEffect, useState } from 'react';
import { readError } from '../../../shared/api';
import { formatWhole } from '../../../shared/lib';
import { LEVELS, LEVEL_WORD, type Level } from '../../../entities/trip';
import { riskRules, type Band, type RiskRules } from '../../../entities/trip/api/rules';

type Col = 'wind_mph' | 'rain_in_hr' | 'snow_in_hr';
const UNIT: Record<Col, string> = { wind_mph: 'mph', rain_in_hr: 'in/h', snow_in_hr: 'in/h' };
const DIGITS: Record<Col, number> = { wind_mph: 0, rain_in_hr: 2, snow_in_hr: 1 };

/**
 * The words for one level in one column, as the board writes them. Bands are lower-bound inclusive; wind is whole
 * mph, so a wind band ends one below the next band's start ("25–34 mph"); rain and snow end at the next start.
 */
export function cell(col: Col, bands: Band[], level: Level): string {
  const n = (v: number) => v.toFixed(DIGITS[col]);
  const unit = UNIT[col];
  if (level === 'low') return bands[0]?.from !== undefined ? `under ${n(bands[0].from)} ${unit}` : '—';
  const i = bands.findIndex((b) => b.level === level);
  const b = bands[i];
  if (!b) return '—';
  if (b.above !== undefined) return `over ${n(b.above)} ${unit}`;
  const next = bands[i + 1];
  if (!next) return `${n(b.from!)} ${unit} or more`;
  const end = next.from !== undefined ? (col === 'wind_mph' ? next.from - 1 : next.from) : next.above!;
  return `${n(b.from!)}–${n(end)} ${unit}`;
}

export function tableRows(rules: RiskRules) {
  return LEVELS.map((level) => ({
    level, word: LEVEL_WORD[level],
    wind: cell('wind_mph', rules.wind_mph, level),
    rain: cell('rain_in_hr', rules.rain_in_hr, level),
    snow: cell('snow_in_hr', rules.snow_in_hr, level),
  }));
}

export function loadLines(rules: RiskRules): string[] {
  const top = rules.wind_mph.find((b) => b.level === 'no_travel')?.from;
  const lines = top !== undefined ? [`Gusts ${top} mph or more: No Travel for any load.`] : [];
  for (const r of rules.load) {
    lines.push(`Gusts ${r.gust_from}–${r.gust_below - 1} mph and over ${formatWhole(r.over_lb)} lb: ${LEVEL_WORD[r.level as Level] ?? r.level}.`);
  }
  return lines;
}

export function useRiskRules(open: boolean) {
  const [state, setState] = useState<{ rules: RiskRules | null; failed: string | null }>({ rules: null, failed: null });
  useEffect(() => {
    if (!open || state.rules) return;
    let live = true;
    riskRules().then((r) => { if (live) setState(r.ok ? { rules: r.data, failed: null } : { rules: null, failed: readError(r.error) }); });
    return () => { live = false; };
  }, [open, state.rules]);
  return state;
}
