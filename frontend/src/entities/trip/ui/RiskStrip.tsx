// The risk strip (boards, parts 2 and 4): the route from start to finish, each stretch in its level's colour and
// as wide as its miles. Read out as words, so the colour is never the only signal.
import type { CSSProperties } from 'react';
import { formatWhole } from '../../../shared/lib';
import { LEVEL_WORD, levelColor, levelRuns, type Route } from '../model/route';

export function RiskStrip({ route }: { route: Route }) {
  const runs = levelRuns(route).filter((r) => r.miles > 0);
  const total = runs.reduce((a, r) => a + r.miles, 0) || 1;
  const label = `Weather along ${route.name}, start to finish: ${runs.map((r) => `${LEVEL_WORD[r.level]} ${formatWhole(r.miles)} mi`).join(', ')}`;
  return (
    <span className="trip-strip" role="img" aria-label={label} data-part="risk-strip">
      {runs.map((r, i) => (
        <span key={i} data-level={r.level} style={{ flexGrow: r.miles / total, '--part': levelColor(r.level) } as CSSProperties} />
      ))}
    </span>
  );
}
