"""Heatmap frames and the departure advisor (plan T5, AC8): both read only the hours the plan has
already fetched — no extra provider call."""

from __future__ import annotations

import base64
from datetime import UTC, datetime, timedelta

from routing.adapters.openmeteo import Reading, hour_key
from routing.services import departure_advisor, heatmap

DEP = datetime(2026, 12, 12, 8, 10, tzinfo=UTC)
CALM = Reading(10, 5, 0.0, 0.0)
WINDY = Reading(40, 30, 0.0, 0.0)  # High; Severe with a load over 40,000 lb
STORM = Reading(60, 40, 0.0, 0.0)  # No Travel


def _hours(start, n, reading):
    return {hour_key(start + timedelta(hours=k)): reading for k in range(n)}


# --- heatmap ----------------------------------------------------------------------------------


def test_heatmap_has_49_hourly_frames_one_byte_per_cell():
    cells = [(41.0, -88.0), (40.0, -95.0), (39.5, -104.0)]
    hours = {i: _hours(DEP - timedelta(hours=1), 60, CALM) for i in range(3)}
    hm = heatmap.build(cells, hours, DEP, load_lb=38_000, cell_deg=0.25)
    assert hm["hours"] == 49 and len(hm["frames"]) == 49
    assert hm["start"] == "2026-12-12T08:00Z"
    assert hm["cell_deg"] == 0.25 and hm["cells"] == [[41.0, -88.0], [40.0, -95.0], [39.5, -104.0]]
    assert all(base64.b64decode(f) == bytes([0, 0, 0]) for f in hm["frames"])


def test_heatmap_applies_the_load_rules_and_shows_each_hours_level():
    hours = {0: {**_hours(DEP, 60, CALM), hour_key(DEP + timedelta(hours=5)): WINDY, hour_key(DEP + timedelta(hours=6)): STORM}}
    light = heatmap.build([(41, -88)], hours, DEP, load_lb=10_000, cell_deg=0.25)
    heavy = heatmap.build([(41, -88)], hours, DEP, load_lb=45_000, cell_deg=0.25)
    assert base64.b64decode(light["frames"][5]) == bytes([2])  # High
    assert base64.b64decode(heavy["frames"][5]) == bytes([3])  # Severe: over 40,000 lb in 35–44 mph
    assert base64.b64decode(light["frames"][6]) == bytes([4])  # No Travel


def test_a_null_or_missing_hour_is_no_forecast_never_low():
    hours = {0: {**_hours(DEP, 60, CALM), hour_key(DEP + timedelta(hours=3)): None}, 1: {}}
    hm = heatmap.build([(41, -88), (40, -90)], hours, DEP, load_lb=10_000, cell_deg=0.25)
    assert base64.b64decode(hm["frames"][3]) == bytes([heatmap.NO_FORECAST, heatmap.NO_FORECAST])
    assert base64.b64decode(hm["frames"][4]) == bytes([0, heatmap.NO_FORECAST])


def test_frames_start_at_the_departures_nearest_hour():
    hm = heatmap.build([(41, -88)], {0: _hours(DEP, 60, CALM)}, DEP + timedelta(minutes=40), load_lb=1_000, cell_deg=0.25)
    assert hm["start"] == "2026-12-12T09:00Z"


# --- departure advisor ------------------------------------------------------------------------


def _route(n=5, spacing=25.0):
    """n checkpoints on cell 0, one per `spacing` miles, one hour apart from departure."""
    return [departure_advisor.Stop(mile=k * spacing, cell=0, offset_s=k * 3600) for k in range(n)]


def test_advisor_suggests_the_earliest_start_that_lowers_high_plus_miles():
    # Windy for the first 4 hours. At +0 stops 0–3 are High (87.5 mi); at +2 only stops 0–1
    # (37.5 mi) — the earliest start that lowers High+ miles, even though +4 avoids all of it.
    hours = {0: {**_hours(DEP, 60, CALM), **_hours(DEP, 4, WINDY)}}
    advice = departure_advisor.suggest(_route(), hours, DEP, load_lb=10_000)
    assert advice == {"offset_h": 2, "level": "high", "miles_avoided": 50.0}


def test_advisor_says_nothing_when_leaving_later_does_not_help():
    hours = {0: _hours(DEP, 60, CALM)}
    assert departure_advisor.suggest(_route(), hours, DEP, load_lb=10_000) is None
    hours = {0: _hours(DEP, 60, WINDY)}
    assert departure_advisor.suggest(_route(), hours, DEP, load_lb=10_000) is None


def test_advisor_never_suggests_a_start_that_is_worse_on_the_other_measure():
    # Later: the worst level drops (No Travel → High) but High+ miles grow — not suggested.
    early = {**_hours(DEP, 60, CALM), hour_key(DEP + timedelta(hours=1)): STORM}
    later = {hour_key(DEP + timedelta(hours=2 + k)): WINDY for k in range(29)}  # every later offset stays High
    hours = {0: {**early, **later}}
    assert departure_advisor.suggest(_route(), hours, DEP, load_lb=10_000) is None


def test_offsets_that_reach_an_hour_with_no_forecast_are_dropped_not_scored():
    # Data ends 6 hours after departure: only +0 (and +2: hours 2–6) fit; later offsets are dropped.
    hours = {0: {**_hours(DEP, 7, CALM), **_hours(DEP, 2, WINDY)}}
    advice = departure_advisor.suggest(_route(), hours, DEP, load_lb=10_000)
    assert advice == {"offset_h": 2, "level": "low", "miles_avoided": 37.5}


def test_arrival_near_the_last_forecast_hour_is_no_error():
    hours = {0: _hours(DEP, 5, WINDY)}  # no hour after arrival: every later offset is dropped
    assert departure_advisor.suggest(_route(), hours, DEP, load_lb=10_000) is None
