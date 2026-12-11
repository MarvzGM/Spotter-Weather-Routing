// Public face of the place entity (the api segment is imported directly by model code, never through here, so a
// piece that imports this index can never reach a server call).
export { MIN_SEARCH_LETTERS, splitMatch, type Place, type PlaceSuggestion } from './model/place';
export { PlaceOption } from './ui/PlaceOption';
