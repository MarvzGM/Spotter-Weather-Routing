// Compare routes (part 4): Back, "3 truck routes · tap one to show it" (or why there are fewer), then one card per
// route. On a computer it is the left panel; on a phone the bottom sheet, sized to its content up to 70 %.
import { Button } from '../../../shared/ui';
import { RouteCard, routeTags, type PlanReply } from '../../../entities/trip';
import { RoadProblems } from '../../../features/road-problems';

export interface RouteCompareProps {
  reply: PlanReply;
  selectedId: string;
  onSelect: (id: string) => void;
  onBack: () => void;
}

const WORDS = ['no', 'one', 'two', 'three'];

export function fewerRoutesReason(reply: PlanReply): string | null {
  if (reply.routes.length >= 3) return null;
  const dropped = reply.notes.find((n) => n.code !== 'grid_coarsened');
  return dropped?.message ?? `Only ${WORDS[reply.routes.length] ?? reply.routes.length} truck ${reply.routes.length === 1 ? 'route exists' : 'routes exist'} between these places.`;
}

export function RouteCompare({ reply, selectedId, onSelect, onBack }: RouteCompareProps) {
  const tags = routeTags(reply.routes, reply.recommended_id);
  const fewer = fewerRoutesReason(reply);
  const n = reply.routes.length;
  return (
    <section className="compare" aria-label="Compare routes" data-part="compare">
      <div className="compare-head">
        <Button size="small" icon="back" onClick={onBack} part="back">Back</Button>
        <span>{n} truck {n === 1 ? 'route' : 'routes'}{n > 1 ? ' · tap one to show it' : ''}</span>
      </div>
      {fewer ? <p className="ui-hint" data-part="fewer-routes">{fewer}</p> : null}
      {reply.routes.map((r) => (
        <RouteCard key={r.id} route={r} loadLb={reply.inputs.load_lb} tag={tags[r.id]}
          recommended={r.id === reply.recommended_id} selected={r.id === selectedId} onSelect={() => onSelect(r.id)}
          problems={<RoadProblems summary={r.summary} />} />
      ))}
    </section>
  );
}
