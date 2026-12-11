# Test cases

One row per case, kept in step with the plan's acceptance criteria (plan 20261211-052516). Status is from the last
run named in the row. Backend: `cd backend && uv run pytest` (202 passed, 2026-12-11). Frontend unit:
`cd frontend && npx vitest run` (139 passed, 2026-12-11). End to end: `cd frontend && npm run e2e` against fixture
Django + the built app, phone 390 and computer 1280, light and dark, console swept on every test
(`e2e/.shots/manifest.json` console_sweep rows).

## Regression

Happy paths that must stay green before every push.

| Flow | Feature | Test | Status | Last run |
|---|---|---|---|---|
| Plan from the form with a picked place, compare routes, open checkpoints | route-map-ui | `frontend/e2e/trip.spec.ts` › plans from the form with a picked place… | PASS | 2026-12-11 (Chromium + WebKit) |
| Weather over time: slider redraws the heat with no request per move | corridor-heatmap | `frontend/e2e/trip.spec.ts` › turns on weather over time… | PASS | 2026-12-11 (Chromium + WebKit) |
| Share link copies, re-plans and reloads | route-map-ui | `frontend/e2e/trip.spec.ts` › Share copies a /trip link… | PASS | 2026-12-11 (Chromium + WebKit) |
| GPS drive mode: dot, miles left, weather-ahead alert, End | route-map-ui | `frontend/e2e/drive.spec.ts` › on time… | PASS | 2026-12-11 |
| Smooth under 4× CPU slowdown (slider + 60 s drive, ≤ 5 % frames over 33 ms) | corridor-heatmap | `frontend/e2e/smoothness.spec.ts` | PASS | 2026-12-11 (Chromium; worst run 0.87 %) |
| Plan API returns routes, checkpoints, drive weather and a recommendation | trip-planning-api | `backend/tests/test_api.py::test_plan_returns_routes_checkpoints_and_a_recommendation` | PASS | 2026-12-11 |
| Risk levels at every threshold edge | risk-engine | `backend/tests/test_risk.py::test_wind_level_edges` (+ rain, snow) | PASS | 2026-12-11 |
| Heatmap has 49 hourly frames | corridor-heatmap | `backend/tests/test_heatmap.py::test_heatmap_has_49_hourly_frames_one_byte_per_cell` | PASS | 2026-12-11 |

| route-map-ui | happy-path <!-- regression-run: 668d394caafbed98790c81c4384ef54ecfc399be 2026-12-11 --> | PASS |
| corridor-heatmap | happy-path <!-- regression-run: 668d394caafbed98790c81c4384ef54ecfc399be 2026-12-11 --> | PASS |
## Feature

### risk-engine

| Case | Kind | Test | Status | Last run |
|---|---|---|---|---|
| Wind, rain and snow levels match the brief at each edge (24.99/25, 0.0999/0.10, 0.49/0.5 …) | happy | `test_risk.py::test_wind_level_edges`, `test_rain_level_edges`, `test_snow_level_edges` | PASS | 2026-12-11 |
| Load rules: wind 35–44 over 40,000 lb is Severe; 55+ is No Travel for any load | happy | `test_risk.py::test_wind_35_to_44_over_40000_lb_is_severe`, `test_wind_55_is_no_travel_for_any_load` | PASS | 2026-12-11 |
| A load rule never lowers a worse weather level | negative | `test_risk.py::test_load_rule_never_lowers_a_worse_weather_level` | PASS | 2026-12-11 |
| Ranking ties at each step: No Travel → Severe → High miles → average risk → time | edge | `test_recommend.py::test_tie_on_no_travel_then_fewer_severe_miles_wins` … `test_tie_on_average_then_shorter_travel_time_wins` | PASS | 2026-12-11 |
| Float noise does not break a tie; a full tie keeps the first route | edge | `test_recommend.py::test_float_noise_does_not_break_a_tie`, `test_full_tie_keeps_the_first_route` | PASS | 2026-12-11 |

### trip-planning-api

| Case | Kind | Test | Status | Last run |
|---|---|---|---|---|
| Plan returns routes, checkpoints, `checkpoint_hours`, recommendation; nothing saved | happy | `test_api.py::test_plan_returns_routes_checkpoints_and_a_recommendation`, `test_nothing_is_saved_and_no_database_is_configured` | PASS | 2026-12-11 |
| Each invalid field is a 400 naming the field; same start and end refused | negative | `test_api.py::test_each_invalid_field_is_a_400_naming_the_field`, `test_origin_equal_to_destination_is_refused` | PASS | 2026-12-11 |
| No truck route (Honolulu) → 400 on destination; arrival past the forecast → 400 | negative | `test_api.py::test_no_truck_route_is_a_400_on_destination`, `test_arrival_past_the_forecast_is_a_400_on_departure` | PASS | 2026-12-11 |
| Provider timeout 502, provider 429 → 503, slow providers stop at the 20 s deadline | negative | `test_api.py::test_provider_timeout_is_a_502`, `test_provider_429_is_a_503_with_retry_after`, `test_slow_providers_hit_the_20_s_planner_deadline_as_a_typed_timeout` | PASS | 2026-12-11 |
| 11th plan in a minute from one IP → 429 | negative | `test_api.py::test_the_11th_plan_in_a_minute_from_one_ip_is_429_with_retry_after` | PASS | 2026-12-11 |
| Incident ids checked for count and format; daily ceiling; expired id says so | negative | `test_api.py::test_incident_ids_are_checked_for_count_and_format`, `test_incident_lookups_stop_at_the_daily_ceiling`, `test_an_incident_tomtom_no_longer_reports_says_so` | PASS | 2026-12-11 |
| Departure 30 min in the past still plans; a past time written with +14:00 is refused | edge | `test_api.py::test_departure_30_min_in_the_past_is_planned`, `test_a_past_departure_written_with_a_plus_14_offset_is_still_refused` | PASS | 2026-12-11 |
| Worst-case drive weather encodes under 0.5 MB | edge | `test_api.py::test_worst_case_checkpoint_hours_encode_under_half_a_megabyte` | PASS | 2026-12-11 |
| Vercel's own hostnames are allowed only on Vercel | edge | `test_api.py::test_allowed_hosts_add_vercels_own_hostnames_only_on_vercel` | PASS | 2026-12-11 |
| Checkpoints every 10/25/50 mi incl. origin and destination; coast to coast ≤ 400 weather locations | edge | `test_sampling.py::test_checkpoints_every_interval_including_origin_and_destination`, `test_coast_to_coast_grid_stays_within_400_locations` | PASS | 2026-12-11 |

### route-map-ui

| Case | Kind | Test | Status | Last run |
|---|---|---|---|---|
| Plan from the form, compare, checkpoints, Traffic view, rules dialog | happy | `trip.spec.ts` › plans from the form…, Layers recolours…, "How risk is scored"… | PASS | 2026-12-11 |
| Maps-style place suggestions after 3 letters; "No places found in the US" | happy / negative | `trip.spec.ts` › plans from the form…, a place search with no match says so; `TripForm.test.tsx` | PASS | 2026-12-11 |
| Empty fields, load out of range, same start and end refused in the form | negative | `trip.spec.ts` › form refuses empty fields…; `TripForm.test.tsx` › keeps the Plan button still… | PASS | 2026-12-11 |
| Server field error shows on its field; busy service shows Retry; second tap sends nothing | negative | `trip.spec.ts` › the server's field error…, a busy service shows Retry…, while planning the button says so… | PASS | 2026-12-11 |
| Offline: notice shows, routes stay usable, console stays clean | edge | `trip.spec.ts` › offline shows the notice… (8 of 8 repeats); `mapErrors.test.ts` | PASS | 2026-12-11 |
| No Travel on every route → stop banner; 2 routes → 2 cards and the reason | edge | `trip.spec.ts` › every route with a No Travel stretch…, two routes give two cards… | PASS | 2026-12-11 |
| Share link: re-plans; passed departure plans from now with the note; bad field → not-valid page | happy / edge / negative | `trip.spec.ts` › Share copies…, a share link whose departure has passed…, a share link with a bad field… | PASS | 2026-12-11 |
| Drive mode: on time → strong winds 25 mi ahead | happy | `drive.spec.ts` › on time… | PASS | 2026-12-11 |
| Drive mode: 1 h late → same checkpoint read at the next hour → heavy rain | edge | `drive.spec.ts` › an hour late… | PASS | 2026-12-11 |
| Drive mode: late past the window → "Plan again for current weather"; 2 h early → early-start line | edge | `drive.spec.ts` › late past the window's last hour…, started 2 h before… | PASS | 2026-12-11 |
| Drive mode: location denied → plain note, routes stay | negative | `drive.spec.ts` › location denied… | PASS | 2026-12-11 |
| Drive start triggers location only once MapLibre is ready | edge | `RouteMap.test.tsx` › waits for MapLibre to enable the location button… | PASS | 2026-12-11 |

### corridor-heatmap

| Case | Kind | Test | Status | Last run |
|---|---|---|---|---|
| 49 hourly frames; load rules applied per hour | happy | `test_heatmap.py::test_heatmap_has_49_hourly_frames_one_byte_per_cell`, `test_heatmap_applies_the_load_rules_and_shows_each_hours_level` | PASS | 2026-12-11 |
| A null or missing hour is "no forecast", never Low | negative | `test_heatmap.py::test_a_null_or_missing_hour_is_no_forecast_never_low` | PASS | 2026-12-11 |
| Latest allowed departure still fills all 49 frames | edge | `test_api.py::test_latest_allowed_departure_still_fills_all_49_heatmap_frames` | PASS | 2026-12-11 |
| Departure advisor: earliest start that helps; silent when later does not help; drops no-forecast offsets | happy / negative / edge | `test_heatmap.py::test_advisor_suggests_the_earliest_start_that_lowers_high_plus_miles`, `test_advisor_says_nothing_when_leaving_later_does_not_help`, `test_offsets_that_reach_an_hour_with_no_forecast_are_dropped_not_scored` | PASS | 2026-12-11 |
| Slider moves the hour and the truck with no request per move | happy | `trip.spec.ts` › turns on weather over time… | PASS | 2026-12-11 |
| Smooth with the CPU slowed 4× (slider drag + 60 s drive), each run twice | edge | `smoothness.spec.ts` (Chromium; WebKit runs the flows without measuring) | PASS | 2026-12-11 |

| route-map-ui | happy:PASS, negative:PASS, edge:PASS <!-- regression-run: 668d394caafbed98790c81c4384ef54ecfc399be 2026-12-11 --> | see-spec |
| corridor-heatmap | happy:PASS, negative:PASS, edge:PASS <!-- regression-run: 668d394caafbed98790c81c4384ef54ecfc399be 2026-12-11 --> | see-spec |
## Discovery

Findings log (2026-12-11, T9 test pass):
- Fixed: a Plan press straight from a field with a bad value was lost (the blur error moved the button mid-press).
- Fixed: drive start logged "Geolocate control triggered before added to a map".
- Fixed: OpenFreeMap's style asks for icons its sprite lacks ("circle-11"), now resolved as empty images.
- Fixed: offline tile requests logged MapLibre errors to the console.
- Known, not fixed: on phone with the slider open, a route time bubble can sit partly under the slider card.
- Not measured: WebKit frame timing (no CDP there; Playwright's WebKit window gave about 30 frames a second even on an empty page).
