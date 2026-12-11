// A compare card (part 4): time, miles and arrival, name + via road + tolls, its tag, the risk strip, the weather
// sentence, then facts (load, road problems, traffic). Tapping the card selects the route; "Show checkpoints" opens
// the list. The road-problems chip is a slot so the feature that fetches details can fill it.
import { useState, type ReactNode } from 'react';
import { formatWhole } from '../../../shared/lib';
import { FactChips, Icon } from '../../../shared/ui';
import {
  TRAFFIC_WORD, formatDuration, loadFact, localDayTime, trafficOf, weatherSentence, type Route,
} from '../model/route';
import { CheckpointList } from './CheckpointList';
import { RiskStrip } from './RiskStrip';

export interface RouteCardProps {
  route: Route;
  loadLb: number;
  tag?: string | undefined;
  recommended: boolean;
  selected: boolean;
  onSelect: () => void;
  /** The road-problems chip (with its details on tap). */
  problems?: ReactNode;
}

export function RouteCard({ route, loadLb, tag, recommended, selected, onSelect, problems }: RouteCardProps) {
  const [open, setOpen] = useState(false);
  const load = loadFact(route, loadLb);
  const traffic = trafficOf(route);
  const arrival = localDayTime(route.arrival, route.checkpoints[route.checkpoints.length - 1]?.tz);
  return (
    <div className="trip-card" role="group" aria-label={route.name} data-sel={selected} data-part="route-card">
      <button type="button" className="trip-card-pick" aria-pressed={selected} onClick={onSelect}>
        <span className="trip-card-top">
          <b>{formatDuration(route.trip_s)}</b>
          <span className="trip-sub">{formatWhole(route.distance_mi)} mi · arrive {arrival}</span>
        </span>
        <span className="trip-card-name">
          <span className="trip-sub">
            {route.name}{route.summary.via ? `, via ${route.summary.via}` : ''}{route.summary.has_tolls ? ' · Has tolls' : ''}
          </span>
          {tag ? <span className="trip-badge">{tag}</span> : null}
          {recommended ? <span className="trip-badge">Recommended</span> : null}
        </span>
        <RiskStrip route={route} />
        <span className="trip-line">{weatherSentence(route)}</span>
      </button>
      <div className="trip-card-facts">
        <FactChips facts={[{ text: load.text, tone: load.tone }]} />
        {problems}
        <span className="trip-traffic" data-traffic={traffic}><Icon name="car" />{TRAFFIC_WORD[traffic]}</span>
      </div>
      <button type="button" className="trip-link" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {open ? 'Hide checkpoints' : `Show ${route.checkpoints.length} checkpoints`}
      </button>
      {open ? <CheckpointList checkpoints={route.checkpoints} /> : null}
    </div>
  );
}
