// Drive mode's card (part 9): "Driving Route B, via I-70 W", "412 mi left · arrive Sat 00:22", the one calm alert,
// and End. While the first position is being found it says so; the map follows the driver meanwhile. No turn-by-turn.
import { formatWhole } from '../../../shared/lib';
import { AlertLine, Button, Icon } from '../../../shared/ui';
import { DRIVE_WORDS, localDayTime, type DriveStatus, type Route } from '../../../entities/trip';

export interface DriveCardProps {
  route: Route;
  /** null until the first position arrives. */
  status: DriveStatus | null;
  onEnd: () => void;
  /** Re-plan with departure = now (from the driver's position when it is known, note r5-f3). */
  onPlanAgain: () => void;
}

export function DriveCard({ route, status, onEnd, onPlanAgain }: DriveCardProps) {
  const zone = route.checkpoints[route.checkpoints.length - 1]?.tz;
  const alert = status?.alert ?? null;
  return (
    <section className="ui-card drive-card" role="region" aria-label="Driving" data-part="drive-card">
      <span className="drive-eyebrow"><Icon name="start" />Driving {route.name}{route.summary.via ? `, via ${route.summary.via}` : ''}</span>
      {status ? (
        <>
          <h2 className="drive-title" data-part="drive-left">
            {formatWhole(status.milesLeft)} mi left · arrive {localDayTime(status.arrival, zone)}
          </h2>
          <span className="ui-hint">Arrival updates from where you are now.</span>
        </>
      ) : (
        <h2 className="drive-title" aria-busy="true">Finding where you are…</h2>
      )}
      {alert?.kind === 'weather' ? (
        <AlertLine tone="mid" words={`${alert.lead} ${DRIVE_WORDS.stop}`} />
      ) : null}
      {alert && alert.kind !== 'weather' ? (
        <AlertLine tone="info" words={alert.text}
          end={<Button size="small" icon="retry" onClick={onPlanAgain} part="plan-again">Plan again</Button>} />
      ) : null}
      <div className="drive-actions">
        <Button onClick={onEnd} part="end-drive">End</Button>
      </div>
    </section>
  );
}
