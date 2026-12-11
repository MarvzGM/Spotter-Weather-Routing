// The planner page (plan T6; T7 adds the map, answer card and compare panel). Note r5-f6: after a plan the page
// writes the trip's inputs into its own URL, so a reload re-plans the same trip; a departure that has passed by then
// moves to now first (note r5-f1) and the page says so in one line.
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { formatDayTime } from '../../shared/lib';
import { checkRequest, decodeQuery, encodeQuery, startNowIfPassed, type PlanReply, type TripRequest } from '../../entities/trip';
import { TripForm } from '../../widgets/trip-form';
import './planner.css';

function readStart(search: string, now: Date): { request: TripRequest | null; movedFrom: Date | null } {
  const asked = decodeQuery(search);
  if (!asked) return { request: null, movedFrom: null };
  const { request, movedFrom } = startNowIfPassed(asked, now);
  return Object.keys(checkRequest(request, now)).length ? { request: null, movedFrom: null } : { request, movedFrom };
}

export default function PlannerPage() {
  const [params, setParams] = useSearchParams();
  const start = useMemo(() => readStart(params.toString(), new Date()), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [reply, setReply] = useState<PlanReply | null>(null);

  function planned(next: PlanReply, request: TripRequest) {
    setReply(next);
    const mode = params.get('mode');
    setParams(`${encodeQuery(request)}${mode ? `&mode=${encodeURIComponent(mode)}` : ''}`, { replace: true });
  }

  return (
    <main className="planner" data-part="planner-page">
      <div className="planner-panel">
        {start.movedFrom ? (
          <p className="ui-hint" data-part="moved-note">
            This trip was set to leave {formatDayTime(start.movedFrom)}; showing it leaving now with current weather.
          </p>
        ) : null}
        <TripForm initial={start.request} autoPlan={!!start.request} onPlanned={planned} />
        {reply ? (
          <p className="ui-hint" role="status" data-part="plan-done">
            {reply.routes.length} {reply.routes.length === 1 ? 'route' : 'routes'} found.
          </p>
        ) : null}
      </div>
    </main>
  );
}
