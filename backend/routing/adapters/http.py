"""The one outbound GET used by every adapter: a timeout of at most 8 s cut to the time left under
the planner's deadline, one retry on a provider 5xx while the plan's retry budget lasts, and typed
errors instead of raw httpx exceptions (plan T3)."""

from __future__ import annotations

import time
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

import httpx

from routing.errors import ProviderError, ProviderRateLimited, ProviderTimeout

CALL_TIMEOUT_S = 8.0
Clock = Callable[[], float]


@dataclass
class RetryBudget:
    """Retries left for one plan (plan T3: at most one retried Open-Meteo chunk per plan)."""

    left: int = 1

    def take(self) -> bool:
        if self.left <= 0:
            return False
        self.left -= 1
        return True


def get_json(
    client: httpx.Client,
    url: str,
    params: Any,
    *,
    deadline: float,
    budget: RetryBudget,
    clock: Clock = time.monotonic,
) -> Any:
    """GET `url` and return its JSON. A 4xx other than 429 is returned to the caller as
    `httpx.HTTPStatusError` so the adapter can read the provider's own error body."""
    while True:
        left = deadline - clock()
        if left <= 0:
            raise ProviderTimeout("No time left for the provider call.")
        try:
            response = client.get(url, params=params, timeout=min(CALL_TIMEOUT_S, left))
        except httpx.TimeoutException as exc:
            raise ProviderTimeout("The provider did not answer in time.") from exc
        except httpx.HTTPError as exc:
            raise ProviderError("The provider could not be reached.") from exc
        if response.status_code == 429:
            raise ProviderRateLimited("Weather service is busy — try again in a minute.")
        if response.status_code >= 500:
            if budget.take():
                continue
            raise ProviderError(f"The provider failed (HTTP {response.status_code}).")
        response.raise_for_status()
        return response.json()
