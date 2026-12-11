"""One throttle for every route: a fixed window per client IP, counted with an atomic cache `add` +
`incr` (Redis in the hosted app), so concurrent requests cannot both read the old count (plan T4).
It never reads `request.user` — there are no accounts and `UNAUTHENTICATED_USER` is None."""

from __future__ import annotations

import time

from django.conf import settings
from django.core.cache import cache
from rest_framework.throttling import BaseThrottle

PERIODS = {"s": 1, "sec": 1, "m": 60, "min": 60, "h": 3600, "hour": 3600, "d": 86400, "day": 86400}


def parse_rate(rate: str) -> tuple[int, int]:
    count, period = rate.split("/")
    return int(count), PERIODS[period]


def client_ip(request) -> str:
    """Behind Vercel (`TRUSTED_PROXY`, set from VERCEL=1) the client is `x-real-ip`, else the first
    X-Forwarded-For hop; anywhere else only the socket address counts, so a sent header changes nothing."""
    meta = request.META
    if settings.TRUSTED_PROXY:
        real = meta.get("HTTP_X_REAL_IP", "").strip()
        if real:
            return real
        forwarded = meta.get("HTTP_X_FORWARDED_FOR", "").split(",")[0].strip()
        if forwarded:
            return forwarded
    return meta.get("REMOTE_ADDR", "unknown")


def count_in_window(key: str, period_s: int) -> int:
    """Atomically count one more event under `key`, which lives one window."""
    cache.add(key, 0, timeout=period_s + 1)
    try:
        return cache.incr(key)
    except ValueError:  # the key expired between add and incr
        cache.add(key, 1, timeout=period_s + 1)
        return 1


class AtomicRateThrottle(BaseThrottle):
    rate_setting = "THROTTLE_PLAN"  # the settings name holding the rate, e.g. "10/min"
    scope = "plan"  # the counter's name; two throttles may share a rate but never a counter

    def allow_request(self, request, view) -> bool:
        limit, period = parse_rate(getattr(settings, self.rate_setting))
        now = time.time()
        window = int(now // period)
        self._wait = (window + 1) * period - now
        key = f"thr:{self.scope}:{client_ip(request)}:{window}"
        return count_in_window(key, period) <= limit

    def wait(self) -> float:
        return self._wait


class PlanThrottle(AtomicRateThrottle):
    rate_setting, scope = "THROTTLE_PLAN", "plan"


class GeocodeThrottle(AtomicRateThrottle):
    rate_setting, scope = "THROTTLE_GEOCODE", "geocode"


class IncidentThrottle(AtomicRateThrottle):
    """Incident lookups run at the geocode rate, on their own counter."""

    rate_setting, scope = "THROTTLE_GEOCODE", "incidents"
