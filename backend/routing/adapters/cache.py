"""Weather cache on the one grid (plan T3). Redis in the hosted app, local memory in dev, through
Django's cache API.

Key = (grid cell size, cell). Value = the UTC hours held + `fetched_at`; TTL 30 min from that first
fetch. A plan that needs hours an entry lacks fetches only those hours — one covering span per cell,
so each cell stays one location — and merges them in. A merge keeps the entry's first `fetched_at`
and only the TTL it has left, so no hour stays cached more than 30 min after it was fetched.

Correctness never depends on the cache: a plan answers from what it read plus what it fetched in
this request and never re-reads after writing. Two plans merging one cell at once may drop each
other's added hours (last writer wins); that costs a later re-fetch, never a wrong or missing hour."""

from __future__ import annotations

from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any, Protocol

from routing.adapters.openmeteo import HOUR_FMT, Hours, LocationRequest, Reading

WEATHER_TTL_S = 30 * 60
ROUTE_TTL_S = 10 * 60
GEOCODE_TTL_S = 24 * 3600
INCIDENT_TTL_S = 5 * 60

# A weather location: ((grid size, cell), (lat, lon) of the cell centre)
CellKey = tuple[tuple[float, tuple[int, int]], tuple[float, float]]
Fetch = Callable[[Sequence[LocationRequest]], list[Hours]]


class CacheBackend(Protocol):
    def get(self, key: str, default: Any = None) -> Any: ...
    def set(self, key: str, value: Any, timeout: float) -> None: ...


def weather_key(size: float, cell: tuple[int, int]) -> str:
    return f"wx:{size:g}:{cell[0]}:{cell[1]}"


def _hour_list(start: datetime, end: datetime) -> list[str]:
    out, t = [], start
    while t <= end:
        out.append(t.strftime(HOUR_FMT))
        t += timedelta(hours=1)
    return out


def _to_store(hours: Hours) -> dict[str, list[float] | None]:
    return {h: None if r is None else [r.gust_mph, r.wind_mph, r.rain_in_hr, r.snow_in_hr] for h, r in hours.items()}


def _from_store(stored: Mapping[str, list[float] | None]) -> Hours:
    return {h: None if v is None else Reading(*v) for h, v in stored.items()}


@dataclass
class _Entry:
    key: str
    fetched_at: float | None  # None: nothing cached yet
    hours: Hours
    missing: list[str]


@dataclass
class WeatherRead:
    needs: dict[CellKey, tuple[datetime, datetime]]
    entries: dict[CellKey, _Entry]
    oldest_fetched_at: float | None = None  # set by complete(): the oldest data this plan used


class WeatherCache:
    def __init__(self, backend: CacheBackend):
        self.backend = backend

    def read(self, needs: Mapping[CellKey, tuple[datetime, datetime]], *, now_ts: float) -> WeatherRead:
        entries = {}
        for cell, (start, end) in needs.items():
            key = weather_key(*cell[0])
            stored = self.backend.get(key)
            fresh = stored is not None and now_ts < stored["fetched_at"] + WEATHER_TTL_S
            hours = _from_store(stored["hours"]) if fresh else {}
            missing = [h for h in _hour_list(start, end) if h not in hours]
            entries[cell] = _Entry(key, stored["fetched_at"] if fresh else None, hours, missing)
        return WeatherRead(dict(needs), entries)

    def complete(self, read: WeatherRead, fetch: Fetch, *, now_ts: float) -> dict[CellKey, Hours]:
        gaps = [(cell, e) for cell, e in read.entries.items() if e.missing]
        if gaps:
            requests = [
                LocationRequest(cell[1][0], cell[1][1], _parse(e.missing[0]), _parse(e.missing[-1]))
                for cell, e in gaps
            ]
            for (_cell, entry), fetched in zip(gaps, fetch(requests)):
                entry.hours = {**entry.hours, **fetched}
                first_fetch = entry.fetched_at if entry.fetched_at is not None else now_ts
                left = first_fetch + WEATHER_TTL_S - now_ts
                if left > 0:
                    self.backend.set(entry.key, {"fetched_at": first_fetch, "hours": _to_store(entry.hours)}, left)
        read.oldest_fetched_at = min(
            (e.fetched_at if e.fetched_at is not None else now_ts for e in read.entries.values()), default=now_ts
        )
        return {cell: e.hours for cell, e in read.entries.items()}

    def hours_for(self, needs: Mapping[CellKey, tuple[datetime, datetime]], fetch: Fetch, *, now_ts: float) -> dict[CellKey, Hours]:
        return self.complete(self.read(needs, now_ts=now_ts), fetch, now_ts=now_ts)


def _parse(hour: str) -> datetime:
    return datetime.strptime(hour, HOUR_FMT).replace(tzinfo=UTC)


def cached(backend: CacheBackend, key: str, ttl_s: float, produce: Callable[[], Any]) -> Any:
    """Routes (by inputs, 10 min), geocode (1 day) and incident details (5 min)."""
    value = backend.get(key)
    if value is None:
        value = produce()
        backend.set(key, value, ttl_s)
    return value
