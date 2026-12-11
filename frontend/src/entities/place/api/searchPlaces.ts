// GET /api/geocode?q= — US places for the suggestion list. A newer search aborts the older one (key), so a slow
// answer for "Chi" can never replace the answer for "Chicago".
import { api, type Result } from '../../../shared/api';
import type { PlaceSuggestion } from '../model/place';

export function searchPlaces(text: string): Promise<Result<PlaceSuggestion[]>> {
  return api().get<PlaceSuggestion[]>('/geocode', { q: text.trim() }, { key: 'place-search' });
}
