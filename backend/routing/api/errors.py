"""The one DRF exception handler: every error leaves as `{code, message, fields?, retry_after?,
request_id}` with no stack trace (plan T4, design §5)."""

from __future__ import annotations

import logging
import math

from rest_framework import exceptions, status
from rest_framework.response import Response

from routing.errors import (
    DailyLimitReached,
    HorizonExceeded,
    NoRoute,
    ProviderError,
    ProviderRateLimited,
    ProviderTimeout,
    ServiceError,
)

log = logging.getLogger(__name__)

STATUS = {
    NoRoute: status.HTTP_400_BAD_REQUEST,
    HorizonExceeded: status.HTTP_400_BAD_REQUEST,
    ProviderTimeout: status.HTTP_502_BAD_GATEWAY,
    ProviderError: status.HTTP_502_BAD_GATEWAY,
    ProviderRateLimited: status.HTTP_503_SERVICE_UNAVAILABLE,
    DailyLimitReached: status.HTTP_503_SERVICE_UNAVAILABLE,
}
MESSAGES = {
    ProviderTimeout: "The route or weather service took too long — try again.",
    ProviderError: "The route or weather service failed — try again in a moment.",
}


def _flatten(detail) -> list[str]:
    if isinstance(detail, dict):
        return [m for v in detail.values() for m in _flatten(v)]
    if isinstance(detail, list):
        return [m for v in detail for m in _flatten(v)]
    return [str(detail)]


def exception_handler(exc, context):
    request = context.get("request")
    body: dict = {}
    if isinstance(exc, ServiceError):
        code = STATUS.get(type(exc), status.HTTP_502_BAD_GATEWAY)
        message = MESSAGES.get(type(exc), str(exc))
        body = {"code": exc.code, "message": message}
        if exc.field:
            body["fields"] = {exc.field: [message]}
        if isinstance(exc, ProviderRateLimited):
            body["retry_after"] = exc.retry_after
    elif isinstance(exc, exceptions.ValidationError):
        code = status.HTTP_400_BAD_REQUEST
        detail = exc.detail if isinstance(exc.detail, dict) else {"non_field_errors": exc.detail}
        body = {"code": "invalid", "message": "Check the highlighted fields.",
                "fields": {k: _flatten(v) for k, v in detail.items()}}
    elif isinstance(exc, exceptions.Throttled):
        code = status.HTTP_429_TOO_MANY_REQUESTS
        wait = max(1, math.ceil(exc.wait or 1))
        body = {"code": "throttled", "message": f"Too many requests — try again in {wait} seconds.", "retry_after": wait}
    elif isinstance(exc, exceptions.APIException):
        code = exc.status_code
        body = {"code": exc.default_code, "message": str(exc.detail)}
    else:
        log.exception("Unhandled error", extra={"request_id": getattr(request, "request_id", "")})
        code = status.HTTP_500_INTERNAL_SERVER_ERROR
        body = {"code": "server_error", "message": "Something went wrong on our side — try again."}
    body["request_id"] = getattr(request, "request_id", "")
    headers = {"Retry-After": str(body["retry_after"])} if "retry_after" in body else None
    return Response(body, status=code, headers=headers)
