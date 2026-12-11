// The road-problems chip on a route card (plan T7): "3 road works · 2 other problems"; a tap lists what TomTom
// says about each, or "Details no longer available" for one it has dropped.
import { Icon } from '../../../shared/ui';
import { formatDuration, problemsText, type RouteSummary } from '../../../entities/trip';
import { useRoadProblems } from '../model/useRoadProblems';

export function RoadProblems({ summary }: { summary: RouteSummary }) {
  const { state, toggle } = useRoadProblems(summary.incident_ids);
  const words = problemsText(summary);
  if (!summary.incident_ids.length) return <span className="ui-fact" data-part="road-problems">{words}</span>;
  const open = state.status === 'open' || state.status === 'failed';
  return (
    <span className="road-problems" data-part="road-problems">
      <button type="button" className="ui-fact road-problems-chip" aria-expanded={open} aria-busy={state.status === 'loading' || undefined}
        onClick={() => { void toggle(); }}>
        <Icon name="warn" />{words}
      </button>
      {state.status === 'failed' ? <span className="ui-alert" data-tone="bad">{state.words}</span> : null}
      {state.status === 'open' ? (
        <ul className="road-problems-list">
          {state.items.map((i) => (
            <li key={i.id} data-available={i.available}>
              {i.available ? (
                <>
                  <b>{i.road ?? 'Road'}</b> — {i.description}
                  {i.where ? <span className="trip-sub"> · {i.where}</span> : null}
                  {i.delay_s ? <span className="trip-sub"> · delay {formatDuration(i.delay_s)}</span> : null}
                </>
              ) : <span className="trip-sub">{i.description}</span>}
            </li>
          ))}
        </ul>
      ) : null}
    </span>
  );
}
