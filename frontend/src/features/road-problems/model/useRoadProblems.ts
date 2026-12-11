// Road-problem details, fetched only when the chip is tapped (TomTom's incident allowance is small).
import { useCallback, useState } from 'react';
import { readError } from '../../../shared/api';
import { incidentDetails, type IncidentDetail } from '../../../entities/trip/api/incidents';

export type ProblemsState =
  | { status: 'closed' } | { status: 'loading' } | { status: 'failed'; words: string } | { status: 'open'; items: IncidentDetail[] };

export function useRoadProblems(ids: string[]) {
  const [state, setState] = useState<ProblemsState>({ status: 'closed' });
  const toggle = useCallback(async () => {
    if (state.status === 'open' || state.status === 'failed') { setState({ status: 'closed' }); return; }
    if (state.status === 'loading' || !ids.length) return;
    setState({ status: 'loading' });
    const r = await incidentDetails(ids);
    setState(r.ok ? { status: 'open', items: r.data } : { status: 'failed', words: readError(r.error) });
  }, [ids, state.status]);
  return { state, toggle };
}
