// The checkpoint list (part 4, "Show checkpoints"): local arrival time, level word with its colour dot, the mile,
// the readings and the reason.
import type { CSSProperties } from 'react';
import { formatWhole } from '../../../shared/lib';
import { LEVEL_WORD, levelColor, localTime, type Checkpoint } from '../model/route';

function readings(c: Checkpoint): string {
  if (c.level === 'no_forecast') return 'No forecast for that hour';
  const parts = [`gusts ${Math.round(c.gust_mph ?? 0)} mph`];
  if ((c.rain_in_hr ?? 0) > 0) parts.push(`rain ${(c.rain_in_hr ?? 0).toFixed(2)} in/h`);
  if ((c.snow_in_hr ?? 0) > 0) parts.push(`snow ${(c.snow_in_hr ?? 0).toFixed(1)} in/h`);
  return parts.join(' · ');
}

export function CheckpointList({ checkpoints }: { checkpoints: Checkpoint[] }) {
  return (
    <ol className="trip-cps" data-part="checkpoints">
      {checkpoints.map((c) => (
        <li key={c.mile} className="trip-cp" data-level={c.level}>
          <b>{localTime(c.eta, c.tz)}</b>
          <span className="trip-cp-lv">
            <i style={{ '--part': levelColor(c.level) } as CSSProperties} aria-hidden />
            {LEVEL_WORD[c.level]} · mile {formatWhole(c.mile)}
          </span>
          <span className="trip-cp-why">{readings(c)}{c.reasons.length ? ` — ${c.reasons.join('; ')}` : ''}</span>
        </li>
      ))}
    </ol>
  );
}
