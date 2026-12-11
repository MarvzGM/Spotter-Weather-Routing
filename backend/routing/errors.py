"""Typed errors raised by adapters and services. The one DRF exception handler (api/errors.py, T4)
maps each to its HTTP answer; nothing here knows about HTTP status codes."""

from __future__ import annotations


class ServiceError(Exception):
    code = "service_error"

    def __init__(self, message: str = "", *, field: str | None = None):
        super().__init__(message or self.code)
        self.field = field


class ProviderTimeout(ServiceError):
    code = "provider_timeout"


class ProviderError(ServiceError):
    code = "provider_error"


class ProviderRateLimited(ServiceError):
    code = "provider_busy"

    def __init__(self, message: str = "", *, retry_after: int = 60):
        super().__init__(message)
        self.retry_after = retry_after


class NoRoute(ServiceError):
    code = "no_route"

    def __init__(self, message: str = "No truck route between these places."):
        super().__init__(message, field="destination")
