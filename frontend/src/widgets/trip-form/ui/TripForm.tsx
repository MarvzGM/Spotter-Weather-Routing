// The trip form card (plan T6; part 5 of approved-IndexPhone / approved-IndexDesktop): From, To, Leave on + At,
// Load weight, Checkpoint every, driver breaks, the Plan button, a failure alert with Retry, and a loading line.
// Errors show after the first Plan press (or after leaving a field once it was touched), never while typing.
import { useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import { zoneShortName, fromLocalFields } from '../../../shared/lib';
import { AlertLine, Button, Card, Field, Segment, Switch } from '../../../shared/ui';
import { INTERVALS, type PlanReply, type TripField, type TripRequest } from '../../../entities/trip';
import { PlacePicker } from '../../../features/pick-place';
import { checkDraft, draftFrom, emptyDraft, toRequest, usePlanTrip, type Draft } from '../../../features/plan-trip';

export interface TripFormProps {
  /** Start from these inputs (a reloaded planner URL or a share link). */
  initial?: TripRequest | null;
  /** Plan at once when `initial` is given and passes the rules. */
  autoPlan?: boolean;
  onPlanned: (reply: PlanReply, request: TripRequest) => void;
  /** Injected clock for tests. */
  now?: () => Date;
}

const SPACING = INTERVALS.map((n) => ({ value: n, text: `${n} mi` }));

export function TripForm({ initial = null, autoPlan = false, onPlanned, now = () => new Date() }: TripFormProps) {
  const [draft, setDraft] = useState<Draft>(() => (initial ? draftFrom(initial) : emptyDraft(now())));
  const [shown, setShown] = useState<Set<TripField>>(() => new Set());
  const { plan, busy, failure, clearFailure } = usePlanTrip();
  const firstRun = useRef(true);

  const errors = checkDraft(draft, now());
  const serverErrors = failure?.fields ?? {};
  const errorFor = (f: TripField) => (shown.has(f) ? errors[f] ?? null : null) ?? serverErrors[f] ?? null;
  const zone = useMemo(() => zoneShortName(fromLocalFields(draft.date, draft.time) ?? now()), [draft.date, draft.time, now]);

  const edit = (patch: Partial<Draft>) => { setDraft((d) => ({ ...d, ...patch })); if (failure) clearFailure(); };
  // Pressing Plan blurs the field first; an error shown on that blur would push the button down before the
  // press ends, and the click would miss it. Plan shows every error itself, so skip the blur's while pressed.
  const pressingPlan = useRef(false);
  const touch = (f: TripField) => {
    if (pressingPlan.current) return;
    setShown((s) => (s.has(f) ? s : new Set(s).add(f)));
  };
  const onPointerDownCapture = (e: PointerEvent) => {
    if (!(e.target as Element).closest('button[type="submit"]')) return;
    pressingPlan.current = true;
    window.addEventListener('pointerup', () => { pressingPlan.current = false; }, { once: true, capture: true });
    window.addEventListener('pointercancel', () => { pressingPlan.current = false; }, { once: true, capture: true });
  };

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    const request = toRequest(draft, now());
    if (!request) {
      setShown(new Set(Object.keys(errors) as TripField[]));
      return;
    }
    const reply = await plan(request);
    if (reply) onPlanned(reply, request);
  }

  useEffect(() => {
    if (!firstRun.current) return;
    firstRun.current = false;
    if (autoPlan && initial) void submit();
    // Runs once, for the inputs the page opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Card label="Plan a trip" part="trip-form">
      <form className="ui-form" noValidate onSubmit={submit} onPointerDownCapture={onPointerDownCapture}>
        <h2 className="ui-card-title">Plan a trip</h2>
        <PlacePicker label="From" part="from" value={draft.origin} error={errorFor('origin')}
          onChange={(origin) => edit({ origin })} />
        <PlacePicker label="To" part="to" value={draft.destination} error={errorFor('destination')}
          onChange={(destination) => edit({ destination })} />
        <div className="ui-pair">
          <Field label="Leave on" error={errorFor('departure')} part="date">
            {({ id, describedBy, invalid }) => (
              <input id={id} className="ui-input" type="date" value={draft.date} aria-invalid={invalid} aria-describedby={describedBy}
                onChange={(e) => edit({ date: e.target.value })} onBlur={() => touch('departure')} />
            )}
          </Field>
          <Field label={zone ? `At (${zone})` : 'At'} part="time">
            {({ id }) => (
              <input id={id} className="ui-input" type="time" value={draft.time}
                aria-invalid={!!errorFor('departure')}
                onChange={(e) => edit({ time: e.target.value })} onBlur={() => touch('departure')} />
            )}
          </Field>
        </div>
        <Field label="Load weight (lb)" error={errorFor('load_lb')} part="load">
          {({ id, describedBy, invalid }) => (
            <input id={id} className="ui-input" inputMode="numeric" autoComplete="off" value={draft.load}
              aria-invalid={invalid} aria-describedby={describedBy}
              onChange={(e) => edit({ load: e.target.value })} onBlur={() => touch('load_lb')} />
          )}
        </Field>
        <Segment label="Checkpoint every" part="interval" value={draft.interval} options={SPACING}
          onChange={(interval) => edit({ interval })} />
        <Switch label="Include driver breaks (HOS)" part="hos" checked={draft.hos} onChange={(hos) => edit({ hos })} />
        {failure ? (
          <div className="ui-alert-box" data-part="plan-failed">
            <AlertLine tone="bad" words={`${failure.title}. ${failure.words}`}
              end={failure.retry ? <Button size="small" icon="retry" onClick={() => { void submit(); }} part="retry">Retry</Button> : undefined} />
          </div>
        ) : null}
        <Button kind="main" type="submit" wide busy={busy} part="plan">{busy ? 'Planning…' : 'Plan trip'}</Button>
        {busy ? (
          <div className="ui-plan-wait" role="status" data-part="planning">
            <p className="ui-hint">Finding truck routes and checking the weather along each one…</p>
            <span className="ui-skeleton-bar" aria-hidden /><span className="ui-skeleton-bar" aria-hidden />
          </div>
        ) : null}
      </form>
    </Card>
  );
}
