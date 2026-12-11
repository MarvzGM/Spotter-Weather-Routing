"""Trip service + API + security layer (plan T4, AC5, AC6, AC12). Providers answer from the recorded
fixtures (conftest), so these run offline and never touch a database."""

from __future__ import annotations

import base64
from datetime import UTC, datetime, timedelta

import httpx
import pytest
from django.conf import settings as django_settings
from django.utils import timezone
from rest_framework.test import APIClient

from routing.adapters import openmeteo, tomtom
from routing.api.providers import live_providers
from routing.errors import HorizonExceeded, ProviderRateLimited, ProviderTimeout
from routing.services import trip_planner

CHICAGO = {"label": "Chicago, IL", "lat": 41.883229, "lon": -87.632398}
DENVER = {"label": "Denver, CO", "lat": 39.7392, "lon": -104.9903}
HONOLULU = {"label": "Honolulu, HI", "lat": 21.3069, "lon": -157.8583}


def _body(**over):
    body = {
        "origin": CHICAGO,
        "destination": DENVER,
        "departure": (timezone.now() + timedelta(hours=3)).isoformat(),
        "load_lb": 38_000,
        "interval_mi": 25,
        "hos": True,
    }
    body.update(over)
    return body


@pytest.fixture
def api():
    return APIClient(REMOTE_ADDR="203.0.113.7")


# --- happy path -------------------------------------------------------------------------------


def test_plan_returns_routes_checkpoints_and_a_recommendation(api):
    r = api.post("/api/trips", _body(), format="json")
    assert r.status_code == 200, r.content
    data = r.json()
    assert 1 <= len(data["routes"]) <= 3
    assert data["recommended_id"] in {route["id"] for route in data["routes"]}
    route = data["routes"][0]
    assert route["summary"]["via"] == "I-80"
    assert route["summary"]["incident_ids"][0].startswith(tomtom.INCIDENT_ID_PREFIX)
    assert len(route["geometry"]) <= 500
    first, last = route["checkpoints"][0], route["checkpoints"][-1]
    assert first["mile"] == 0 and last["mile"] == pytest.approx(route["distance_mi"], abs=0.05)
    assert first["tz"] == "America/Chicago" and last["tz"] == "America/Denver"
    assert first["level"] in {"low", "moderate", "high", "severe", "no_travel"}
    assert set(route["miles_by_level"]) == {"low", "moderate", "high", "severe", "no_travel"}
    assert sum(route["miles_by_level"].values()) == pytest.approx(route["distance_mi"], abs=0.05)  # display rounding
    assert data["planned_at"] and data["forecast_at"]
    assert r["X-Request-Id"]


def test_hos_adds_breaks_to_the_arrival(api):
    with_hos = api.post("/api/trips", _body(hos=True), format="json").json()
    without = api.post("/api/trips", _body(hos=False), format="json").json()
    a = datetime.fromisoformat(with_hos["routes"][0]["arrival"])
    b = datetime.fromisoformat(without["routes"][0]["arrival"])
    assert a - b >= timedelta(hours=10)  # a ~14 h drive passes 8 h and 11 h: 30 min + 10 h


def test_checkpoint_hours_give_drive_mode_two_bytes_per_hour_per_cell(api):
    data = api.post("/api/trips", _body(), format="json").json()
    ch = data["checkpoint_hours"]
    assert len(ch["cells"]) == len(ch["data"])
    raw = base64.b64decode(ch["data"][0])
    assert len(raw) == 2 * ch["hours"]
    assert all(level <= 5 for level in raw[0::2]) and all(cause <= 3 for cause in raw[1::2])
    cells_used = {cp["cell"] for route in data["routes"] for cp in route["checkpoints"]}
    assert cells_used == set(range(len(ch["cells"])))


def test_reply_carries_the_heatmap_and_the_departure_advice(api):
    data = api.post("/api/trips", _body(), format="json").json()
    hm = data["heatmap"]
    assert hm["hours"] == 49 and len(hm["frames"]) == 49
    assert len(base64.b64decode(hm["frames"][0])) == len(hm["cells"]) <= 400
    assert "advisor" in data and (data["advisor"] is None or data["advisor"]["offset_h"] in range(2, 25, 2))


def test_latest_allowed_departure_still_fills_all_49_heatmap_frames(api):
    data = api.post("/api/trips", _body(departure=(timezone.now() + timedelta(days=12) - timedelta(minutes=5)).isoformat()),
                    format="json").json()
    frames = [base64.b64decode(f) for f in data["heatmap"]["frames"]]
    assert len(frames) == 49 and all(5 not in f for f in frames)


def test_nothing_is_saved_and_no_database_is_configured():
    # With no DATABASES setting Django fills in its dummy engine, which refuses every query.
    engines = {db.get("ENGINE") for db in django_settings.DATABASES.values()}
    assert engines <= {"django.db.backends.dummy"}
    assert "django.contrib.auth" not in django_settings.INSTALLED_APPS
    assert "django.contrib.sessions" not in django_settings.INSTALLED_APPS


def test_departure_30_min_in_the_past_is_planned(api):
    r = api.post("/api/trips", _body(departure=(timezone.now() - timedelta(minutes=30)).isoformat()), format="json")
    assert r.status_code == 200, r.content


def test_reply_stays_under_one_megabyte(api):
    r = api.post("/api/trips", _body(interval_mi=10), format="json")
    assert len(r.content) <= 1_000_000


# --- validation 400s --------------------------------------------------------------------------


@pytest.mark.parametrize(
    "over, field",
    [
        ({"origin": {**CHICAGO, "label": "Ch"}}, "origin"),
        ({"origin": {**CHICAGO, "lat": 91}}, "origin"),
        ({"destination": {**DENVER, "lon": -181}}, "destination"),
        ({"destination": {**CHICAGO, "lat": CHICAGO["lat"] + 0.001}}, "destination"),  # < 1 mile apart
        ({"load_lb": 999}, "load_lb"),
        ({"load_lb": 80_001}, "load_lb"),
        ({"load_lb": "80001"}, "load_lb"),  # a string, not a number
        ({"interval_mi": 30}, "interval_mi"),
        ({"interval_mi": 25.0001}, "interval_mi"),
        ({"hos": "yes"}, "hos"),
        ({"departure": "2026-12-12T08:00"}, "departure"),  # no offset
    ],
)
def test_each_invalid_field_is_a_400_naming_the_field(api, over, field):
    r = api.post("/api/trips", _body(**over), format="json")
    assert r.status_code == 400
    body = r.json()
    assert body["code"] == "invalid" and field in body["fields"]
    assert body["request_id"] == r["X-Request-Id"]


def test_origin_equal_to_destination_is_refused(api):
    r = api.post("/api/trips", _body(destination=CHICAGO), format="json")
    assert r.status_code == 400 and "destination" in r.json()["fields"]


@pytest.mark.parametrize("hours", [-2, 12 * 24 + 1])
def test_departure_outside_now_minus_1h_to_now_plus_12_days_is_refused(api, hours):
    r = api.post("/api/trips", _body(departure=(timezone.now() + timedelta(hours=hours)).isoformat()), format="json")
    assert r.status_code == 400 and "departure" in r.json()["fields"]


def test_a_past_departure_written_with_a_plus_14_offset_is_still_refused(api):
    past = (timezone.now() - timedelta(hours=3)).astimezone(timezone.get_fixed_timezone(14 * 60))
    r = api.post("/api/trips", _body(departure=past.isoformat()), format="json")
    assert r.status_code == 400 and "departure" in r.json()["fields"]


def test_no_truck_route_is_a_400_on_destination(api):
    r = api.post("/api/trips", _body(origin=HONOLULU, destination=CHICAGO), format="json")
    assert r.status_code == 400
    assert r.json()["code"] == "no_route" and "destination" in r.json()["fields"]


# --- typed provider errors and the deadline ---------------------------------------------------


def _raise(exc):
    def plan(*args, **kwargs):
        raise exc

    return plan


def test_arrival_past_the_forecast_is_a_400_on_departure(api, monkeypatch):
    monkeypatch.setattr(trip_planner, "plan_trip", _raise(HorizonExceeded()))
    r = api.post("/api/trips", _body(), format="json")
    assert r.status_code == 400 and r.json()["code"] == "horizon_exceeded" and "departure" in r.json()["fields"]


def test_provider_timeout_is_a_502(api, monkeypatch):
    monkeypatch.setattr(trip_planner, "plan_trip", _raise(ProviderTimeout()))
    r = api.post("/api/trips", _body(), format="json")
    assert r.status_code == 502 and r.json()["code"] == "provider_timeout"
    assert "Traceback" not in r.content.decode()


def test_provider_429_is_a_503_with_retry_after(api, monkeypatch):
    monkeypatch.setattr(trip_planner, "plan_trip", _raise(ProviderRateLimited()))
    r = api.post("/api/trips", _body(), format="json")
    assert r.status_code == 503 and r.json()["retry_after"] == 60
    assert r.json()["message"] == "Weather service is busy — try again in a minute."


def test_an_unexpected_error_is_a_500_without_a_stack_trace(api, monkeypatch):
    monkeypatch.setattr(trip_planner, "plan_trip", _raise(KeyError("boom")))
    r = api.post("/api/trips", _body(), format="json")
    assert r.status_code == 500 and r.json()["code"] == "server_error"
    assert "boom" not in r.content.decode() and "Traceback" not in r.content.decode()


def test_slow_providers_hit_the_20_s_planner_deadline_as_a_typed_timeout():
    """Each call takes the full time it is given (at most 8 s): routing ends at 8 s, the first
    weather chunk at 16 s, the second gets 4 s and times out at 20 s — never past the deadline."""
    clock = {"t": 0.0}

    def handler(request):
        timeout = request.extensions["timeout"]["read"]
        clock["t"] += timeout
        if timeout < 8:
            raise httpx.ReadTimeout("slow", request=request)
        from routing.adapters.fixture_transport import _handler

        return _handler(request)

    client = httpx.Client(transport=httpx.MockTransport(handler))
    providers = live_providers(client, key="k", cache=None, clock=lambda: clock["t"])
    now = datetime.now(UTC)
    inputs = trip_planner.TripInputs(
        origin=(CHICAGO["lat"], CHICAGO["lon"]), destination=(DENVER["lat"], DENVER["lon"]),
        departure=now + timedelta(hours=2), load_lb=38_000, interval_mi=25, hos=True,
    )
    with pytest.raises(ProviderTimeout):
        trip_planner.plan_trip(inputs, providers, now=now, clock=lambda: clock["t"])
    assert clock["t"] <= 20.0


def test_a_route_whose_arrival_has_no_forecast_is_dropped_and_none_left_is_horizon_exceeded():
    now = datetime(2026, 12, 11, 23, 30, tzinfo=UTC)
    departure = now + timedelta(days=12)
    long_route = tomtom.RouteOption(
        points=[(41.88, -87.63), (39.74, -104.99)], length_mi=920, travel_s=6 * 86400,
        traffic_delay_s=0, instructions=[(0, 0), (920 * 1609.344, 6 * 86400)],
        summary=tomtom.RouteSummary(None, False, {}, {}, ()),
    )

    def routes(inputs, deadline):
        return [long_route]

    def weather(needs, deadline):
        raise AssertionError("no weather call once every arrival is past the forecast")

    providers = trip_planner.Providers(routes=routes, weather=weather, zone_at=lambda lat, lon: "UTC")
    inputs = trip_planner.TripInputs((41.88, -87.63), (39.74, -104.99), departure, 38_000, 25, False)
    with pytest.raises(HorizonExceeded):
        trip_planner.plan_trip(inputs, providers, now=now)


def test_worst_case_checkpoint_hours_encode_under_half_a_megabyte():
    cells = [(30.0 + i * 0.25, -100.0) for i in range(400)]
    start = datetime(2026, 12, 10, 23, tzinfo=UTC)
    n = 385
    hours = {i: {openmeteo.hour_key(start + timedelta(hours=k)): openmeteo.Reading(40, 30, 0.3, 1.5) for k in range(n)} for i in range(400)}
    encoded = trip_planner.encode_checkpoint_hours(cells, hours, start, n, load_lb=45_000)
    size = len(str(encoded["data"])) + len(str(encoded["cells"]))
    assert encoded["hours"] == 385
    assert size <= 500_000


# --- throttle, keyed per client IP ------------------------------------------------------------


@pytest.fixture
def one_throttle_window(monkeypatch):
    """The throttle counts in fixed clock windows (one per minute for "N/min"). A test's requests take real time,
    so on a real clock they can straddle a window edge and start a fresh count; pin the throttle's clock inside one
    window so the count is what the test sent."""
    from types import SimpleNamespace

    from routing.api import throttles

    monkeypatch.setattr(throttles, "time", SimpleNamespace(time=lambda: 1_800_000_030.0))


def test_the_11th_plan_in_a_minute_from_one_ip_is_429_with_retry_after(settings, one_throttle_window):
    settings.THROTTLE_PLAN = "10/min"
    a, b = APIClient(REMOTE_ADDR="198.51.100.1"), APIClient(REMOTE_ADDR="198.51.100.2")
    codes = [a.post("/api/trips", _body(), format="json").status_code for _ in range(11)]
    assert codes[:10] == [200] * 10 and codes[10] == 429
    blocked = a.post("/api/trips", _body(), format="json")
    assert blocked.json()["code"] == "throttled" and blocked.json()["retry_after"] > 0
    assert b.post("/api/trips", _body(), format="json").status_code == 200  # another IP is not blocked


def test_behind_the_trusted_proxy_the_throttle_keys_on_the_real_client_ip(settings, one_throttle_window):
    settings.THROTTLE_PLAN = "2/min"
    settings.TRUSTED_PROXY = True
    proxy = APIClient(REMOTE_ADDR="10.0.0.1")
    for _ in range(2):
        assert proxy.post("/api/trips", _body(), format="json", HTTP_X_REAL_IP="198.51.100.9").status_code == 200
    assert proxy.post("/api/trips", _body(), format="json", HTTP_X_REAL_IP="198.51.100.9").status_code == 429
    assert proxy.post("/api/trips", _body(), format="json", HTTP_X_REAL_IP="198.51.100.10").status_code == 200


def test_without_the_trusted_proxy_a_forwarded_header_cannot_dodge_the_throttle(settings, one_throttle_window):
    settings.THROTTLE_PLAN = "2/min"
    settings.TRUSTED_PROXY = False
    c = APIClient(REMOTE_ADDR="198.51.100.20")
    codes = [c.post("/api/trips", _body(), format="json", HTTP_X_FORWARDED_FOR=f"1.2.3.{i}").status_code for i in range(3)]
    assert codes == [200, 200, 429]


# --- geocode, incidents, rules, health --------------------------------------------------------


def test_geocode_returns_places(api):
    r = api.get("/api/geocode", {"q": "Chi"})
    assert r.status_code == 200
    first = r.json()[0]
    assert first == {"label": "Chicago, IL", "name": "Chicago", "address": "Chicago, IL", "kind": "city",
                     "lat": 41.883229, "lon": -87.632398}


@pytest.mark.parametrize("q", ["", "Ch", "  C "])
def test_geocode_needs_three_letters(api, q):
    assert api.get("/api/geocode", {"q": q}).status_code == 400


INCIDENT = tomtom.INCIDENT_ID_PREFIX + "TTR20705371008024000"


def test_incident_details_in_plain_words(api):
    r = api.get("/api/incidents", {"ids": INCIDENT})
    assert r.status_code == 200
    item = r.json()[0]
    assert item["id"] == INCIDENT and item["available"] is True and item["road"] == "I-80 W"


def test_an_incident_tomtom_no_longer_reports_says_so(api):
    gone = tomtom.INCIDENT_ID_PREFIX + "TTR00000000000000000"
    r = api.get("/api/incidents", {"ids": gone})
    assert r.status_code == 200
    assert r.json() == [{"id": gone, "available": False, "description": "Details no longer available"}]


@pytest.mark.parametrize(
    "ids",
    [",".join(f"TTR{i}" for i in range(21)), "TTR1/../x", "TTR1?key=x", "a" * 101, ""],
)
def test_incident_ids_are_checked_for_count_and_format(api, ids):
    assert api.get("/api/incidents", {"ids": ids}).status_code == 400


def test_incident_lookups_stop_at_the_daily_ceiling(api, settings):
    settings.INCIDENT_DAILY_CAP = 2
    for i in range(2):
        assert api.get("/api/incidents", {"ids": f"{INCIDENT[:-1]}{i}"}).status_code == 200
    r = api.get("/api/incidents", {"ids": f"{INCIDENT[:-1]}9"})
    assert r.status_code == 503 and r.json()["code"] == "daily_limit"
    assert api.get("/api/incidents", {"ids": f"{INCIDENT[:-1]}0"}).status_code == 200  # cached: no provider call


def test_rules_come_from_the_risk_module(api):
    r = api.get("/api/rules")
    assert r.status_code == 200
    rules = r.json()
    assert rules["wind_mph"][0] == {"from": 25.0, "level": "moderate"}
    assert rules["load"][0] == {"gust_from": 45.0, "gust_below": 55.0, "over_lb": 30_000, "level": "no_travel"}


def test_health_makes_no_provider_call(api):
    r = api.get("/api/health")
    assert r.status_code == 200 and r.json() == {"status": "ok"} and r["X-Request-Id"]


def test_security_headers_are_set(api):
    r = api.get("/api/health")
    assert r["X-Content-Type-Options"] == "nosniff"
    assert r["X-Frame-Options"] == "DENY"
    assert r["Referrer-Policy"] == "same-origin"


def test_only_json_bodies_are_accepted(api):
    r = api.post("/api/trips", "origin=x", content_type="application/x-www-form-urlencoded")
    assert r.status_code == 415


def test_allowed_hosts_add_vercels_own_hostnames_only_on_vercel():
    from config import settings

    local = settings.allowed_hosts({"DJANGO_ALLOWED_HOSTS": "localhost,127.0.0.1"})
    assert local == ["localhost", "127.0.0.1"]
    on_vercel = settings.allowed_hosts({
        "VERCEL": "1",
        "VERCEL_URL": "spotter-abc123.vercel.app",
        "VERCEL_BRANCH_URL": "spotter-git-main.vercel.app",
        "VERCEL_PROJECT_PRODUCTION_URL": "spotter.vercel.app",
    })
    assert on_vercel == ["localhost", "127.0.0.1", "spotter-abc123.vercel.app", "spotter-git-main.vercel.app", "spotter.vercel.app"]
    # Vercel's names are ignored off Vercel, and an empty one adds nothing.
    assert settings.allowed_hosts({"VERCEL_URL": "x.vercel.app"}) == ["localhost", "127.0.0.1"]
    assert settings.allowed_hosts({"VERCEL": "1", "VERCEL_URL": ""}) == ["localhost", "127.0.0.1"]
