// One maps-style suggestion row (part 5): a round tile (pin for a place, buildings for a city), the name with the
// typed letters in bold, and the grey address line under it.
import { Icon } from '../../../shared/ui';
import { splitMatch, type PlaceSuggestion } from '../model/place';

export function PlaceOption({ place, typed }: { place: PlaceSuggestion; typed: string }) {
  const { before, hit, after } = splitMatch(place.name, typed);
  return (
    <>
      <span className="ui-tile" data-kind={place.kind}><Icon name={place.kind === 'city' ? 'city' : 'pin'} /></span>
      <span className="ui-ac-text">
        <span className="ui-ac-name">{before}<b>{hit}</b>{after}</span>
        {place.address && place.address !== place.name ? <span className="ui-ac-line">{place.address}</span> : null}
      </span>
    </>
  );
}
