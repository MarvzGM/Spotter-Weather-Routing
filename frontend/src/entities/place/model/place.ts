// A place picked from the suggestion list: the label shown and sent, and its point. The server never re-geocodes
// the text (plan T4), so a place counts only once it was picked.
import type { NamedPoint } from '../../../shared/lib';

export type Place = NamedPoint;

/** One suggestion row from GET /api/geocode. */
export interface PlaceSuggestion extends Place {
  name: string;
  address: string;
  kind: 'city' | 'place';
}

export const MIN_SEARCH_LETTERS = 3;

/** The name split around the first case-blind match of what was typed, for bolding the typed letters. */
export function splitMatch(name: string, typed: string): { before: string; hit: string; after: string } {
  const q = typed.trim();
  const at = q ? name.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (at < 0) return { before: name, hit: '', after: '' };
  return { before: name.slice(0, at), hit: name.slice(at, at + q.length), after: name.slice(at + q.length) };
}
