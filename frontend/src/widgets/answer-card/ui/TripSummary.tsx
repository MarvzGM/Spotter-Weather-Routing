// The one-line trip summary over the results (boards: "Chicago → Denver / Leave Fri 12 Dec 08:00 · 38,000 lb" + Edit).
import { formatDayTime, formatWhole } from '../../../shared/lib';
import { Button } from '../../../shared/ui';
import type { TripRequest } from '../../../entities/trip';

const short = (label: string) => label.split(',')[0] ?? label;

export function TripSummary({ request, onEdit, editWords = 'Edit' }: { request: TripRequest; onEdit: () => void; editWords?: string }) {
  return (
    <section className="ui-card trip-summary" aria-label="Trip" data-part="trip-summary">
      <div className="trip-summary-text">
        <b>{short(request.origin.label)} → {short(request.destination.label)}</b>
        <span>Leave {formatDayTime(new Date(request.departure))} · {formatWhole(request.load_lb)} lb</span>
      </div>
      <Button size="small" icon="edit" onClick={onEdit} part="edit">{editWords}</Button>
    </section>
  );
}
