// Place suggestions for what is typed: wait 0.5 s after the last key and at least 3 letters (plan T6), then ask the
// server. A newer search aborts the older one in the API client; an aborted answer is ignored here.
import { useEffect, useState } from 'react';
import { readError } from '../../../shared/api';
import { useDebounced } from '../../../shared/lib';
import { searchPlaces } from '../../../entities/place/api/searchPlaces';
import { MIN_SEARCH_LETTERS, type PlaceSuggestion } from '../../../entities/place';

export const SEARCH_WAIT_MS = 500;

export interface PlaceSearch {
  options: PlaceSuggestion[];
  loading: boolean;
  /** Plain words when the search itself failed (not "no match"). */
  failed: string | null;
  /** True once a search for the current text has answered. */
  answered: boolean;
}

export function usePlaceSearch(text: string, enabled: boolean): PlaceSearch {
  const query = text.trim();
  const settled = useDebounced(query, SEARCH_WAIT_MS);
  const [state, setState] = useState<PlaceSearch & { for: string }>({ for: '', options: [], loading: false, failed: null, answered: false });
  const long = enabled && settled.length >= MIN_SEARCH_LETTERS;

  useEffect(() => {
    if (!long) return;
    let live = true;
    setState((s) => ({ ...s, loading: true }));
    searchPlaces(settled).then((r) => {
      if (!live) return;
      if (r.ok) setState({ for: settled, options: r.data, loading: false, failed: null, answered: true });
      else if (r.error.code !== 'aborted') setState({ for: settled, options: [], loading: false, failed: readError(r.error), answered: true });
    });
    return () => { live = false; };
  }, [settled, long]);

  if (!enabled || query.length < MIN_SEARCH_LETTERS) return { options: [], loading: false, failed: null, answered: false };
  // While the text is ahead of the last answer, the last list stays up (as in maps apps) and the search counts as
  // running; "no places found" is said only for an answer to exactly this text.
  const stale = state.for !== query;
  return { options: state.options, loading: stale || state.loading, failed: stale ? null : state.failed, answered: !stale && state.answered };
}
