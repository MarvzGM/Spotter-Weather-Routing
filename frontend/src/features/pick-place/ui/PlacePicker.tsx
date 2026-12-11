// The place field (plan T6, part 5): MUI's Autocomplete for the combobox behaviour (keys, focus, click-away,
// ARIA), drawn as the board's maps-style list. A place counts only once picked from the list; typing after a pick
// clears it, so the form can never send text the server would have to geocode.
import Autocomplete from '@mui/material/Autocomplete';
import { useState } from 'react';
import { Field } from '../../../shared/ui';
import { MIN_SEARCH_LETTERS, PlaceOption, type Place, type PlaceSuggestion } from '../../../entities/place';
import { usePlaceSearch } from '../model/usePlaceSearch';

export interface PlacePickerProps {
  label: string;
  value: Place | null;
  onChange: (place: Place | null) => void;
  error?: string | null;
  part: string;
}

const NO_MATCH = 'No places found in the US. Check the spelling.';

function asSuggestion(p: Place): PlaceSuggestion {
  return { ...p, name: p.label, address: p.label, kind: 'place' };
}

export function PlacePicker({ label, value, onChange, error, part }: PlacePickerProps) {
  const [text, setText] = useState(value?.label ?? '');
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const picked = value ? asSuggestion(value) : null;
  const typing = focused && (!value || text !== value.label);
  const search = usePlaceSearch(text, typing);
  const open = typing && !dismissed && text.trim().length >= MIN_SEARCH_LETTERS;

  return (
    <Field label={label} error={error ?? null} part={part}>
      {({ id, describedBy, invalid }) => (
        <Autocomplete<PlaceSuggestion, false, false, false>
          id={id}
          open={open}
          options={search.options}
          value={picked}
          inputValue={text}
          filterOptions={(o) => o}
          getOptionLabel={(o) => o.label}
          isOptionEqualToValue={(a, b) => a.lat === b.lat && a.lon === b.lon && a.label === b.label}
          loading={search.loading && !search.options.length}
          loadingText="Searching…"
          noOptionsText={search.failed ?? NO_MATCH}
          onClose={() => setDismissed(true)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onInputChange={(_e, next, reason) => {
            setText(next);
            if (reason === 'reset') return;
            setDismissed(false);
            if (value && next !== value.label) onChange(null);
          }}
          onChange={(_e, next) => onChange(next ? { label: next.label, lat: next.lat, lon: next.lon } : null)}
          slotProps={{ paper: { className: 'ui-ac' }, listbox: { 'aria-label': 'Suggested places' } as object }}
          clearIcon={null}
          popupIcon={null}
          autoHighlight
          renderOption={({ key, ...props }, option) => (
            <li key={key} {...props} data-part="place-option"><PlaceOption place={option} typed={text} /></li>
          )}
          renderInput={(params) => (
            <div ref={params.InputProps.ref}>
              <input
                {...params.inputProps}
                className="ui-input"
                placeholder="City or address in the US"
                autoComplete="off"
                aria-invalid={invalid}
                aria-describedby={describedBy}
              />
            </div>
          )}
        />
      )}
    </Field>
  );
}
