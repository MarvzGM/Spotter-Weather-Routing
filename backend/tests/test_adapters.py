"""Adapters (plan T3, AC7): the shared HTTP helper, TomTom, Open-Meteo, the merging weather cache,
time zones and fixture mode. The clock is passed in, frozen at fixed UTC instants (incl. 23:30); the
network is an httpx MockTransport, so nothing here leaves the machine."""

from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs, urlparse

import httpx
import pytest

from routing.adapters import cache as wx_cache
from routing.adapters import openmeteo, timezones, tomtom
from routing.adapters.fixture_transport import FIXTURES, fixture_client
from routing.adapters.http import RetryBudget, get_json
from routing.errors import NoRoute, ProviderError, ProviderRateLimited, ProviderTimeout

NOW = datetime(2026, 12, 11, 23, 30, tzinfo=UTC)
FAR = 10_000.0  # a deadline that never runs out in these tests (monotonic seconds)


def _clock(t=0.0):
    return lambda: t


def _client(handler):
    return httpx.Client(transport=httpx.MockTransport(handler))


# --- the shared HTTP helper -------------------------------------------------------------------


def test_one_retry_on_5xx_then_success():
    calls = []

    def handler(request):
        calls.append(request)
        return httpx.Response(503 if len(calls) == 1 else 200, json={"ok": True})

    assert get_json(_client(handler), "https://x.test/a", {}, deadline=FAR, budget=RetryBudget(1), clock=_clock()) == {"ok": True}
    assert len(calls) == 2


def test_no_retry_left_means_provider_error():
    with pytest.raises(ProviderError):
        get_json(_client(lambda r: httpx.Response(500)), "https://x.test/a", {}, deadline=FAR, budget=RetryBudget(0), clock=_clock())


def test_provider_429_is_rate_limited_with_retry_after():
    with pytest.raises(ProviderRateLimited) as err:
        get_json(_client(lambda r: httpx.Response(429)), "https://x.test/a", {}, deadline=FAR, budget=RetryBudget(1), clock=_clock())
    assert err.value.retry_after == 60


def test_network_timeout_is_provider_timeout():
    def handler(request):
        raise httpx.ReadTimeout("slow", request=request)

    with pytest.raises(ProviderTimeout):
        get_json(_client(handler), "https://x.test/a", {}, deadline=FAR, budget=RetryBudget(1), clock=_clock())


def test_timeout_is_cut_to_the_time_left_and_refused_when_none_is_left():
    seen = []

    def handler(request):
        seen.append(request.extensions["timeout"]["read"])
        return httpx.Response(200, json={})

    get_json(_client(handler), "https://x.test/a", {}, deadline=3.0, budget=RetryBudget(0), clock=_clock(0.0))
    assert seen == [3.0]  # min(8 s, 3 s left)
    with pytest.raises(ProviderTimeout):
        get_json(_client(handler), "https://x.test/a", {}, deadline=3.0, budget=RetryBudget(0), clock=_clock(3.0))


# --- TomTom -----------------------------------------------------------------------------------


def test_route_request_sends_truck_weight_and_clamps_a_past_departure_to_now():
    seen = {}

    def handler(request):
        seen.update(parse_qs(urlparse(str(request.url)).query))
        return httpx.Response(200, json=json.loads((FIXTURES / "route_chicago_denver.json").read_text())["body"])

    options = tomtom.route_options(
        _client(handler), key="k", origin=(41.88, -87.63), destination=(39.74, -104.99),
        departure=NOW - timedelta(minutes=30), load_lb=38_000, now=NOW, deadline=FAR, budget=RetryBudget(1), clock=_clock(),
    )
    assert len(options) == 3
    assert seen["vehicleWeight"] == [str(round(73_000 * 0.4536))]
    assert seen["travelMode"] == ["truck"] and seen["vehicleCommercial"] == ["true"]
    assert seen["maxAlternatives"] == ["2"] and seen["alternativeType"] == ["anyRoute"]
    assert seen["departAt"] == ["now"]
    assert seen["sectionType"] == ["tollRoad", "traffic"]


def test_future_departure_is_sent_as_given():
    seen = {}

    def handler(request):
        seen.update(parse_qs(urlparse(str(request.url)).query))
        return httpx.Response(200, json=json.loads((FIXTURES / "route_chicago_denver.json").read_text())["body"])

    tomtom.route_options(
        _client(handler), key="k", origin=(41.88, -87.63), destination=(39.74, -104.99),
        departure=NOW + timedelta(hours=3), load_lb=10_000, now=NOW, deadline=FAR, budget=RetryBudget(1), clock=_clock(),
    )
    assert seen["departAt"] == ["2026-12-12T02:30:00Z"]


def test_no_route_answer_is_a_typed_no_route_on_destination():
    with pytest.raises(NoRoute) as err:
        tomtom.route_options(
            fixture_client(), key="k", origin=(21.31, -157.86), destination=(41.88, -87.63),
            departure=NOW, load_lb=10_000, now=NOW, deadline=FAR, budget=RetryBudget(1), clock=_clock(),
        )
    assert err.value.field == "destination"


def test_place_search_returns_name_address_kind_and_position():
    places = tomtom.search_places(fixture_client(), key="k", query="Chi", deadline=FAR, clock=_clock())
    assert places[0] == tomtom.Place("Chicago", "Chicago, IL", "city", 41.883229, -87.632398)
    park = [p for p in places if p.kind == "place"][0]
    assert park.name == "Lincoln (Abraham) Park" and park.address.endswith("IL 60614")


def test_place_search_is_us_only_with_typeahead():
    seen = {}

    def handler(request):
        seen.update(parse_qs(urlparse(str(request.url)).query))
        return httpx.Response(200, json={"results": []})

    tomtom.search_places(_client(handler), key="k", query="Den", deadline=FAR, clock=_clock())
    assert seen["countrySet"] == ["US"] and seen["typeahead"] == ["true"]


@pytest.mark.parametrize("query", ["Chi?key=other&limit=99", "St. Louis/Park", "a#b", "New York"])
def test_place_search_text_stays_inside_the_path_segment(query):
    seen = []

    def handler(request):
        seen.append(request.url)
        return httpx.Response(200, json={"results": []})

    tomtom.search_places(_client(handler), key="k", query=query, deadline=FAR, clock=_clock())
    url = seen[0]
    assert parse_qs(url.query.decode())["key"] == ["k"]
    assert parse_qs(url.query.decode())["limit"] == ["6"]
    assert url.path == f"/search/2/search/{query}.json"  # decoded path holds the text, nothing more


def test_incident_details_are_read_in_plain_words():
    ids = [tomtom.INCIDENT_ID_PREFIX + "TTR20705371008024000"]
    details = tomtom.incident_details(fixture_client(), key="k", ids=ids, deadline=FAR, clock=_clock())
    first = details[0]
    assert first.id == ids[0]
    assert first.road == "I-80 W"
    assert first.description.startswith("Roadworks")
    assert "Exit 121" in first.where


# --- Open-Meteo windows and batches -----------------------------------------------------------


def test_window_runs_from_departure_to_the_later_of_arrival_plus_24h_and_departure_plus_48h():
    dep = datetime(2026, 12, 12, 8, 20, tzinfo=UTC)
    start, end = openmeteo.window(dep, dep + timedelta(hours=10), NOW)
    assert start == datetime(2026, 12, 12, 8, tzinfo=UTC)
    assert end == datetime(2026, 12, 14, 9, tzinfo=UTC)  # departure + 48 h, hour rounded up
    start, end = openmeteo.window(dep, dep + timedelta(hours=40), NOW)
    assert end == datetime(2026, 12, 15, 1, tzinfo=UTC)  # arrival + 24 h, hour rounded up


def test_latest_departure_with_a_long_trip_never_asks_past_the_allowed_range():
    dep = NOW + timedelta(days=12)
    _, end = openmeteo.window(dep, dep + timedelta(days=6), NOW)
    assert end == openmeteo.last_allowed_hour(NOW) == datetime(2026, 12, 26, 23, tzinfo=UTC)


def _weather_handler(log, fail_status=None, fail_on=()):
    """Fake Open-Meteo: one value per hour = the hour's index since the epoch day, per location."""
    state = {"calls": 0}

    def handler(request):
        q = parse_qs(urlparse(str(request.url)).query)
        log.append(q)
        state["calls"] += 1
        if fail_status and state["calls"] in fail_on:
            return httpx.Response(fail_status)
        lats = q["latitude"][0].split(",")
        starts = q["start_hour"][0].split(",")
        ends = q["end_hour"][0].split(",")
        out = []
        for i in range(len(lats)):
            s = datetime.fromisoformat(starts[min(i, len(starts) - 1)])
            e = datetime.fromisoformat(ends[min(i, len(ends) - 1)])
            times, t = [], s
            while t <= e:
                times.append(t.strftime("%Y-%m-%dT%H:%M"))
                t += timedelta(hours=1)
            n = len(times)
            out.append({"hourly": {"time": times, "wind_gusts_10m": [10.0] * n, "wind_speed_10m": [5.0] * n,
                                   "rain": [0.01] * n, "showers": [0.02] * n, "snowfall": [0.0] * n}})
        return httpx.Response(200, json=out if len(out) > 1 else out[0])

    return handler


def _req(lat, lon, start, end):
    return openmeteo.LocationRequest(lat, lon, start, end)


def test_cold_fetch_sends_one_utc_window_and_reads_rain_plus_showers():
    log = []
    s, e = datetime(2026, 12, 12, 0, tzinfo=UTC), datetime(2026, 12, 12, 3, tzinfo=UTC)
    got = openmeteo.fetch_hours(_client(_weather_handler(log)), [_req(41.875, -87.625, s, e), _req(39.625, -104.875, s, e)],
                                deadline=FAR, budget=RetryBudget(1), clock=_clock())
    assert log[0]["start_hour"] == ["2026-12-12T00:00"] and log[0]["timezone"] == ["GMT"]
    assert log[0]["wind_speed_unit"] == ["mph"] and log[0]["precipitation_unit"] == ["inch"]
    reading = got[1]["2026-12-12T03:00"]
    assert reading == openmeteo.Reading(gust_mph=10.0, wind_mph=5.0, rain_in_hr=pytest.approx(0.03), snow_in_hr=0.0)


def test_a_null_hour_is_kept_as_no_forecast():
    def handler(request):
        return httpx.Response(200, json={"hourly": {"time": ["2026-12-12T00:00", "2026-12-12T01:00"], "wind_gusts_10m": [9.0, None],
                                                    "wind_speed_10m": [5.0, None], "rain": [0.0, None], "showers": [0.0, None], "snowfall": [0.0, None]}})

    s = datetime(2026, 12, 12, 0, tzinfo=UTC)
    got = openmeteo.fetch_hours(_client(handler), [_req(1, 1, s, s + timedelta(hours=1))], deadline=FAR, budget=RetryBudget(1), clock=_clock())
    assert got[0]["2026-12-12T00:00"] is not None
    assert got[0]["2026-12-12T01:00"] is None


def test_requests_are_split_into_chunks_of_at_most_100_locations():
    log = []
    s = datetime(2026, 12, 12, 0, tzinfo=UTC)
    reqs = [_req(30 + i * 0.01, -90, s, s) for i in range(250)]
    got = openmeteo.fetch_hours(_client(_weather_handler(log)), reqs, deadline=FAR, budget=RetryBudget(1), clock=_clock())
    assert [len(q["latitude"][0].split(",")) for q in log] == [100, 100, 50]
    assert len(got) == 250


def test_a_5xx_on_two_chunks_retries_only_the_first_then_fails():
    log = []
    s = datetime(2026, 12, 12, 0, tzinfo=UTC)
    reqs = [_req(30 + i * 0.01, -90, s, s) for i in range(150)]
    # chunk 1 fails, its one retry succeeds; chunk 2 fails and the plan's retry is already spent
    handler = _weather_handler(log, fail_status=500, fail_on={1, 3})
    with pytest.raises(ProviderError):
        openmeteo.fetch_hours(_client(handler), reqs, deadline=FAR, budget=RetryBudget(1), clock=_clock())
    assert len(log) == 3


# --- the merging weather cache ----------------------------------------------------------------


class FakeCache:
    """Django-cache-shaped store with a call log and an injectable clock."""

    def __init__(self):
        self.data, self.log, self.now = {}, [], 0.0

    def get(self, key, default=None):
        self.log.append(("get", key))
        value, expires = self.data.get(key, (None, 0))
        return value if value is not None and self.now < expires else default

    def get_many(self, keys):
        return {k: v for k in keys if (v := self.get(k)) is not None}

    def set(self, key, value, timeout):
        self.log.append(("set", key))
        self.data[key] = (value, self.now + timeout)


def _fetcher(log):
    client = _client(_weather_handler(log))

    def fetch(requests):
        return openmeteo.fetch_hours(client, requests, deadline=FAR, budget=RetryBudget(1), clock=_clock())

    return fetch


def _hours(start, n):
    return [(start + timedelta(hours=k)).strftime("%Y-%m-%dT%H:%M") for k in range(n)]


CELL_A, CELL_B = ((0.25, (167, -351)), (41.875, -87.625)), ((0.25, (158, -420)), (39.625, -104.875))
DEP1 = datetime(2026, 12, 12, 0, tzinfo=UTC)


def test_second_identical_plan_makes_no_provider_call():
    store, log = FakeCache(), []
    weather = wx_cache.WeatherCache(store)
    needs = {CELL_A: (DEP1, DEP1 + timedelta(hours=5))}
    weather.hours_for(needs, _fetcher(log), now_ts=0)
    weather.hours_for(needs, _fetcher(log), now_ts=60)
    assert len(log) == 1


def test_a_plan_with_another_departure_sharing_a_cell_gets_its_own_hours():
    store, log = FakeCache(), []
    weather = wx_cache.WeatherCache(store)
    weather.hours_for({CELL_A: (DEP1, DEP1 + timedelta(hours=5))}, _fetcher(log), now_ts=0)
    later = DEP1 + timedelta(hours=10)
    got = weather.hours_for({CELL_A: (later, later + timedelta(hours=5))}, _fetcher(log), now_ts=60)
    assert set(_hours(later, 6)) <= set(got[CELL_A])
    assert log[1]["start_hour"] == ["2026-12-12T10:00"]  # only the missing hours are asked


def test_partial_hit_on_two_cells_sends_per_location_hour_lists_and_a_covering_span():
    store, log = FakeCache(), []
    weather = wx_cache.WeatherCache(store)
    weather.hours_for({CELL_A: (DEP1 + timedelta(hours=4), DEP1 + timedelta(hours=6)),
                       CELL_B: (DEP1, DEP1 + timedelta(hours=2))}, _fetcher(log), now_ts=0)
    # A now holds 04–06 and needs 02–08 (gaps on both sides); B holds 00–02 and needs 00–05.
    got = weather.hours_for({CELL_A: (DEP1 + timedelta(hours=2), DEP1 + timedelta(hours=8)),
                             CELL_B: (DEP1, DEP1 + timedelta(hours=5))}, _fetcher(log), now_ts=60)
    second = log[1]
    assert len(second["latitude"][0].split(",")) == 2  # one request, each cell one location
    assert second["start_hour"] == ["2026-12-12T02:00,2026-12-12T03:00"]
    assert second["end_hour"] == ["2026-12-12T08:00,2026-12-12T05:00"]
    assert set(_hours(DEP1 + timedelta(hours=2), 7)) <= set(got[CELL_A])
    assert set(_hours(DEP1, 6)) <= set(got[CELL_B])


def test_two_concurrent_merges_into_one_cell_both_get_every_needed_hour():
    store, log = FakeCache(), []
    weather = wx_cache.WeatherCache(store)
    weather.hours_for({CELL_A: (DEP1, DEP1 + timedelta(hours=2))}, _fetcher(log), now_ts=0)
    store.log.clear()
    need1 = {CELL_A: (DEP1, DEP1 + timedelta(hours=6))}
    need2 = {CELL_A: (DEP1 + timedelta(hours=20), DEP1 + timedelta(hours=24))}
    read1 = weather.read(need1, now_ts=10)
    read2 = weather.read(need2, now_ts=10)  # both reads before either write
    got1 = weather.complete(read1, _fetcher(log), now_ts=10)
    got2 = weather.complete(read2, _fetcher(log), now_ts=10)
    kinds = [k for k, _ in store.log]
    assert kinds.index("set") > max(i for i, k in enumerate(kinds) if k == "get")
    assert set(_hours(DEP1, 7)) <= set(got1[CELL_A])
    assert set(_hours(DEP1 + timedelta(hours=20), 5)) <= set(got2[CELL_A])


def test_a_merge_keeps_the_first_fetch_time_so_the_entry_expires_30_min_after_it():
    store, log = FakeCache(), []
    weather = wx_cache.WeatherCache(store)
    weather.hours_for({CELL_A: (DEP1, DEP1 + timedelta(hours=2))}, _fetcher(log), now_ts=0)
    store.now = 20 * 60
    weather.hours_for({CELL_A: (DEP1, DEP1 + timedelta(hours=8))}, _fetcher(log), now_ts=20 * 60)
    store.now = 30 * 60 - 1
    assert store.get(wx_cache.weather_key(*CELL_A[0])) is not None
    store.now = 30 * 60
    assert store.get(wx_cache.weather_key(*CELL_A[0])) is None


def test_hours_in_different_zones_are_all_present_for_every_checkpoint_eta():
    # Chicago (UTC−6) and Denver (UTC−7) checkpoints with ETAs late in the UTC day: a local-time
    # window would shift Denver's hours by one and drop the last ETA hour.
    store, log = FakeCache(), []
    weather = wx_cache.WeatherCache(store)
    dep = datetime(2026, 12, 12, 22, 0, tzinfo=UTC)
    etas = {CELL_A: dep + timedelta(minutes=40), CELL_B: dep + timedelta(hours=15, minutes=50)}
    arrival = max(etas.values())
    start, end = openmeteo.window(dep, arrival, NOW)
    got = weather.hours_for({c: (start, end) for c in etas}, _fetcher(log), now_ts=0)
    for cell, eta in etas.items():
        hour = openmeteo.hour_key(eta)
        assert hour in got[cell]


# --- time zones and fixture mode --------------------------------------------------------------


def test_time_zone_comes_from_an_offline_lookup():
    assert timezones.zone_at(41.88, -87.63) == "America/Chicago"
    assert timezones.zone_at(39.74, -104.99) == "America/Denver"


def test_fixture_mode_serves_recorded_answers_for_any_window():
    client = fixture_client()
    s = datetime(2027, 1, 5, 0, tzinfo=UTC)
    got = openmeteo.fetch_hours(client, [_req(41.875, -87.625, s, s + timedelta(hours=30))], deadline=FAR, budget=RetryBudget(1), clock=_clock())
    assert len(got[0]) == 31 and all(v is not None for v in got[0].values())
    options = tomtom.route_options(client, key="k", origin=(41.88, -87.63), destination=(39.74, -104.99), departure=NOW,
                                   load_lb=10_000, now=NOW, deadline=FAR, budget=RetryBudget(1), clock=_clock())
    assert len(options) == 3
