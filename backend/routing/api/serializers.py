"""Input-shape validation only (plan T4). Strict types: a number sent as a string, a float where a
whole number belongs, or "yes" for a boolean is refused rather than coerced. Route-dependent rules
(no truck route, arrival past the forecast) are typed service errors, not serializer checks."""

from __future__ import annotations

import math
import re
from datetime import datetime, timedelta

from django.utils import timezone
from rest_framework import serializers

from routing.domain.geo import haversine_mi

MIN_SEPARATION_MI = 1.0
LOAD_MIN_LB, LOAD_MAX_LB = 1_000, 80_000
INTERVALS = (10, 25, 50)
EARLIEST_DEPARTURE = timedelta(hours=1)
LATEST_DEPARTURE = timedelta(days=12)
INCIDENT_ID = re.compile(r"^[A-Za-z0-9_:\-]{1,100}$")
MAX_INCIDENT_IDS = 20


class StrictFloat(serializers.Field):
    default_error_messages = {"invalid": "A number is required."}

    def __init__(self, *, min_value: float, max_value: float, **kwargs):
        self.min_value, self.max_value = min_value, max_value
        super().__init__(**kwargs)

    def to_internal_value(self, data):
        if isinstance(data, bool) or not isinstance(data, int | float) or not math.isfinite(data):
            self.fail("invalid")
        if not self.min_value <= data <= self.max_value:
            raise serializers.ValidationError(f"Must be between {self.min_value:g} and {self.max_value:g}.")
        return float(data)

    def to_representation(self, value):
        return value


class StrictInt(serializers.Field):
    default_error_messages = {"invalid": "A whole number is required."}

    def to_internal_value(self, data):
        if type(data) is not int:
            self.fail("invalid")
        return data

    def to_representation(self, value):
        return value


class StrictBool(serializers.Field):
    default_error_messages = {"invalid": "true or false is required."}

    def to_internal_value(self, data):
        if type(data) is not bool:
            self.fail("invalid")
        return data

    def to_representation(self, value):
        return value


class PlaceSerializer(serializers.Serializer):
    label = serializers.CharField(min_length=3, max_length=120, trim_whitespace=True)
    lat = StrictFloat(min_value=-90, max_value=90)
    lon = StrictFloat(min_value=-180, max_value=180)


class TripRequestSerializer(serializers.Serializer):
    origin = PlaceSerializer()
    destination = PlaceSerializer()
    departure = serializers.CharField(max_length=40)
    load_lb = StrictInt()
    interval_mi = StrictInt()
    hos = StrictBool()

    def validate_departure(self, value: str) -> datetime:
        try:
            parsed = datetime.fromisoformat(value)
        except ValueError:
            raise serializers.ValidationError("Use an ISO 8601 date and time with its offset.") from None
        if parsed.tzinfo is None:
            raise serializers.ValidationError("Include the time zone offset, e.g. 2026-12-12T08:00-06:00.")
        now = self.context.get("now") or timezone.now()
        if parsed < now - EARLIEST_DEPARTURE:
            raise serializers.ValidationError("Departure can be at most 1 hour ago.")
        if parsed > now + LATEST_DEPARTURE:
            raise serializers.ValidationError("Departure can be at most 12 days ahead — the forecast ends after that.")
        return parsed

    def validate_load_lb(self, value: int) -> int:
        if not LOAD_MIN_LB <= value <= LOAD_MAX_LB:
            raise serializers.ValidationError(f"Load must be {LOAD_MIN_LB:,}–{LOAD_MAX_LB:,} lb.")
        return value

    def validate_interval_mi(self, value: int) -> int:
        if value not in INTERVALS:
            raise serializers.ValidationError("Checkpoint spacing must be 10, 25 or 50 miles.")
        return value

    def validate(self, attrs):
        a, b = attrs["origin"], attrs["destination"]
        if haversine_mi((a["lat"], a["lon"]), (b["lat"], b["lon"])) < MIN_SEPARATION_MI:
            raise serializers.ValidationError({"destination": "Pick a destination at least 1 mile from the start."})
        return attrs


class GeocodeQuerySerializer(serializers.Serializer):
    q = serializers.CharField(min_length=3, max_length=120, trim_whitespace=True)


class IncidentQuerySerializer(serializers.Serializer):
    ids = serializers.CharField(max_length=MAX_INCIDENT_IDS * 101)

    def validate_ids(self, value: str) -> list[str]:
        ids = value.split(",")
        if len(ids) > MAX_INCIDENT_IDS:
            raise serializers.ValidationError(f"At most {MAX_INCIDENT_IDS} ids per request.")
        if not all(INCIDENT_ID.match(i) for i in ids):
            raise serializers.ValidationError("Ids may hold only letters, digits, -, _ and : (at most 100 characters).")
        return ids
