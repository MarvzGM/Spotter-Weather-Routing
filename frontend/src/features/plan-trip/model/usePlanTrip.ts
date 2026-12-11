// The one user action "plan this trip": send the request once (a second tap while it runs does nothing), and turn
// the answer into either the reply or plain words — field errors on their fields, everything else in one alert.
import { useCallback, useRef, useState } from 'react';
import { readError, type ApiError } from '../../../shared/api';
import { planTrip } from '../../../entities/trip/api/planTrip';
import type { FieldErrors, PlanReply, TripField, TripRequest } from '../../../entities/trip';

const FIELDS: TripField[] = ['origin', 'destination', 'departure', 'load_lb', 'interval_mi'];

export interface PlanFailure {
  /** Plain words for the alert (with the short reference when the server gave one). */
  words: string;
  /** A short bold title for the alert. */
  title: string;
  /** Errors to show on their fields. */
  fields: FieldErrors;
  /** Worth offering Retry (the request itself was fine). */
  retry: boolean;
}

export function describeFailure(error: ApiError): PlanFailure {
  const fields: FieldErrors = {};
  let other: string | undefined;
  for (const [k, msgs] of Object.entries(error.fields ?? {})) {
    const first = msgs[0];
    if (!first) continue;
    if ((FIELDS as string[]).includes(k)) fields[k as TripField] = first;
    else other ??= first;
  }
  if (error.code === 'invalid' || error.code === 'no_route' || error.code === 'horizon_exceeded' || Object.keys(fields).length) {
    return { title: 'Check the trip', words: other ?? error.message ?? 'Check the highlighted fields.', fields, retry: false };
  }
  const busy = error.status === 503 || error.status === 429;
  return {
    title: busy ? 'Service is busy' : error.code === 'network' ? 'No connection' : 'Could not plan the trip',
    words: readError(error), fields, retry: true,
  };
}

export function usePlanTrip() {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<PlanFailure | null>(null);

  const plan = useCallback(async (request: TripRequest): Promise<PlanReply | null> => {
    if (running.current) return null;
    running.current = true;
    setBusy(true);
    setFailure(null);
    try {
      const result = await planTrip(request);
      if (result.ok) return result.data;
      setFailure(describeFailure(result.error));
      return null;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);

  return { plan, busy, failure, clearFailure: () => setFailure(null) };
}
