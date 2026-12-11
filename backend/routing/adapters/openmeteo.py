"""Open-Meteo adapter: batched multi-location hourly forecasts in UTC (plan T3, README choices 9–11).

Hours are UTC instants keyed "YYYY-MM-DDTHH:00"; a cold fetch asks one UTC window for every
location, a partial hit asks per-location `start_hour`/`end_hour` lists, at most 100 locations per
request. A null hour is kept as None ("no forecast"), never read as calm weather."""

from __future__ import annotations

import time
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

import httpx

from routing.adapters.http import Clock, RetryBudget, get_json
from routing.errors import ProviderError

URL = "https://api.open-meteo.com/v1/forecast"
VARIABLES = "wind_gusts_10m,wind_speed_10m,rain,showers,snowfall"
MAX_LOCATIONS_PER_REQUEST = 100
FORECAST_LAST_DAY_OFFSET = 15  # hours are accepted up to today (UTC) + 15 days 23:00 (choice 9)
HOUR_FMT = "%Y-%m-%dT%H:%M"


@dataclass(frozen=True)
class Reading:
    gust_mph: float
    wind_mph: float
    rain_in_hr: float  # rain + showers (choice 10)
    snow_in_hr: float


@dataclass(frozen=True)
class LocationRequest:
    lat: float
    lon: float
    start: datetime  # first UTC hour wanted (inclusive)
    end: datetime  # last UTC hour wanted (inclusive)


Hours = dict[str, Reading | None]


def hour_key(t: datetime) -> str:
    """The forecast hour an instant reads: rounded to the nearest hour (choice 9)."""
    t = t.astimezone(UTC)
    rounded = t.replace(minute=0, second=0, microsecond=0) + (timedelta(hours=1) if t.minute >= 30 else timedelta())
    return rounded.strftime(HOUR_FMT)


def floor_hour(t: datetime) -> datetime:
    return t.astimezone(UTC).replace(minute=0, second=0, microsecond=0)


def ceil_hour(t: datetime) -> datetime:
    f = floor_hour(t)
    return f if f == t.astimezone(UTC) else f + timedelta(hours=1)


def last_allowed_hour(now: datetime) -> datetime:
    today = now.astimezone(UTC).replace(hour=0, minute=0, second=0, microsecond=0)
    return today + timedelta(days=FORECAST_LAST_DAY_OFFSET, hours=23)


def window(departure: datetime, arrival: datetime, now: datetime) -> tuple[datetime, datetime]:
    """departure … max(arrival + 24 h, departure + 48 h), whole UTC hours, clamped to the allowed range."""
    start = floor_hour(departure)
    end = ceil_hour(max(arrival + timedelta(hours=24), departure + timedelta(hours=48)))
    return start, min(end, last_allowed_hour(now))


def _hours_of(item: dict) -> Hours:
    h = item.get("hourly", {})
    out: Hours = {}
    for k, t in enumerate(h.get("time", [])):
        values = [h[v][k] for v in ("wind_gusts_10m", "wind_speed_10m", "rain", "showers", "snowfall")]
        if any(v is None for v in values):
            out[t] = None
        else:
            gust, wind, rain, showers, snow = values
            out[t] = Reading(gust, wind, rain + showers, snow)
    return out


def _params(chunk: Sequence[LocationRequest]) -> dict[str, str]:
    starts = [r.start.strftime(HOUR_FMT) for r in chunk]
    ends = [r.end.strftime(HOUR_FMT) for r in chunk]
    same = len(set(starts)) == 1 and len(set(ends)) == 1
    return {
        "latitude": ",".join(f"{r.lat:.4f}" for r in chunk),
        "longitude": ",".join(f"{r.lon:.4f}" for r in chunk),
        "hourly": VARIABLES,
        "wind_speed_unit": "mph",
        "precipitation_unit": "inch",
        "timezone": "GMT",
        "start_hour": starts[0] if same else ",".join(starts),
        "end_hour": ends[0] if same else ",".join(ends),
    }


def fetch_hours(
    client: httpx.Client,
    requests: Sequence[LocationRequest],
    *,
    deadline: float,
    budget: RetryBudget,
    clock: Clock = time.monotonic,
) -> list[Hours]:
    """One Hours dict per request, in the same order."""
    out: list[Hours] = []
    for i in range(0, len(requests), MAX_LOCATIONS_PER_REQUEST):
        chunk = requests[i : i + MAX_LOCATIONS_PER_REQUEST]
        try:
            body = get_json(client, URL, _params(chunk), deadline=deadline, budget=budget, clock=clock)
        except httpx.HTTPStatusError as exc:
            raise ProviderError(f"Weather request refused (HTTP {exc.response.status_code}).") from exc
        items = body if isinstance(body, list) else [body]
        if len(items) != len(chunk):
            raise ProviderError("Weather answer did not match the locations asked.")
        out.extend(_hours_of(item) for item in items)
    return out
