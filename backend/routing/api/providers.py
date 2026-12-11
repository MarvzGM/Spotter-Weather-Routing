"""Composition root for the trip planner: builds the live (or fixture) provider functions that
`trip_planner.plan_trip` receives, so the use case never builds HTTP clients or caches itself."""

from __future__ import annotations

import hashlib
import time
from collections.abc import Callable, Sequence
from datetime import UTC, datetime
from typing import Any

import httpx
from django.conf import settings

from routing.adapters import openmeteo, tomtom
from routing.adapters.cache import ROUTE_TTL_S, CacheBackend, CellKey, WeatherCache, cached
from routing.adapters.fixture_transport import fixture_client
from routing.adapters.http import RetryBudget
from routing.adapters.openmeteo import Hours
from routing.adapters.timezones import zone_at
from routing.services.trip_planner import Providers, TripInputs, WeatherResult


def provider_client() -> httpx.Client:
    if settings.PROVIDER_MODE == "fixture":
        return fixture_client()
    return httpx.Client(headers={"User-Agent": "spotter-weather-routing"})


class _NoCache:
    def get(self, key: str, default: Any = None) -> Any:
        return default

    def set(self, key: str, value: Any, timeout: float) -> None:
        return None


def live_providers(
    client: httpx.Client, *, key: str, cache: CacheBackend | None, clock: Callable[[], float] = time.monotonic
) -> Providers:
    store: CacheBackend = cache if cache is not None else _NoCache()

    def routes(inputs: TripInputs, deadline: float) -> list[tomtom.RouteOption]:
        now = datetime.now(UTC)
        depart = "now" if inputs.departure <= now else inputs.departure.astimezone(UTC).strftime("%Y%m%d%H%M")
        raw = f"{inputs.origin}|{inputs.destination}|{depart}|{inputs.load_lb}"
        route_key = "rt:" + hashlib.sha256(raw.encode()).hexdigest()[:32]

        def fetch() -> list[tomtom.RouteOption]:
            return tomtom.route_options(
                client, key=key, origin=inputs.origin, destination=inputs.destination, departure=inputs.departure,
                load_lb=inputs.load_lb, now=now, deadline=deadline, budget=RetryBudget(1), clock=clock,
            )

        return cached(store, route_key, ROUTE_TTL_S, fetch)

    def weather(needs: dict[CellKey, tuple[datetime, datetime]], deadline: float) -> WeatherResult:
        budget = RetryBudget(1)  # at most one retried Open-Meteo chunk per plan

        def fetch(requests: Sequence[openmeteo.LocationRequest]) -> list[Hours]:
            return openmeteo.fetch_hours(client, requests, deadline=deadline, budget=budget, clock=clock)

        weather_cache = WeatherCache(store)
        read = weather_cache.read(needs, now_ts=time.time())
        hours = weather_cache.complete(read, fetch, now_ts=time.time())
        return hours, read.oldest_fetched_at

    return Providers(routes=routes, weather=weather, zone_at=zone_at)
