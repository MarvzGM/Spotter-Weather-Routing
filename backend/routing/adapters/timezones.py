"""Each checkpoint's display time zone from an offline lat/lon lookup (README choice 11)."""

from __future__ import annotations

from functools import lru_cache

from tzfpy import get_tz


@lru_cache(maxsize=4096)
def zone_at(lat: float, lon: float) -> str:
    return get_tz(lon, lat) or "UTC"  # tzfpy takes (lng, lat)
