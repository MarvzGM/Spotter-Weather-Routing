"""HTTP views: parse with a serializer, call the use case or adapter, shape the reply. No business
rules here; errors are raised and shaped by the one exception handler (api/errors.py)."""

from __future__ import annotations

import time
from datetime import UTC, datetime

from django.conf import settings
from django.core.cache import cache
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from routing.adapters import tomtom
from routing.adapters.cache import GEOCODE_TTL_S, INCIDENT_TTL_S, cached
from routing.api.providers import live_providers, provider_client
from routing.api.serializers import GeocodeQuerySerializer, IncidentQuerySerializer, TripRequestSerializer
from routing.api.throttles import GeocodeThrottle, IncidentThrottle, PlanThrottle, count_in_window
from routing.domain import risk
from routing.errors import DailyLimitReached
from routing.services import trip_planner

GEOCODE_LIMIT = 5
LOOKUP_DEADLINE_S = 8.0


class HealthView(APIView):
    def get(self, request):
        return Response({"status": "ok"})


class TripView(APIView):
    throttle_classes = [PlanThrottle]

    def post(self, request):
        now = timezone.now()
        s = TripRequestSerializer(data=request.data, context={"now": now})
        s.is_valid(raise_exception=True)
        v = s.validated_data
        inputs = trip_planner.TripInputs(
            origin=(v["origin"]["lat"], v["origin"]["lon"]),
            destination=(v["destination"]["lat"], v["destination"]["lon"]),
            departure=v["departure"], load_lb=v["load_lb"], interval_mi=v["interval_mi"], hos=v["hos"],
        )
        with provider_client() as client:
            providers = live_providers(client, key=settings.TOMTOM_API_KEY, cache=cache)
            plan = trip_planner.plan_trip(inputs, providers, now=now)
        echo = {**v, "departure": v["departure"].isoformat()}
        return Response({"inputs": echo, **plan})


class GeocodeView(APIView):
    throttle_classes = [GeocodeThrottle]

    def get(self, request):
        s = GeocodeQuerySerializer(data=request.query_params)
        s.is_valid(raise_exception=True)
        query = s.validated_data["q"]

        def search():
            with provider_client() as client:
                places = tomtom.search_places(client, key=settings.TOMTOM_API_KEY, query=query,
                                              deadline=time.monotonic() + LOOKUP_DEADLINE_S, limit=GEOCODE_LIMIT)
            return [{"label": p.address, "name": p.name, "address": p.address, "kind": p.kind, "lat": p.lat, "lon": p.lon}
                    for p in places[:GEOCODE_LIMIT]]

        return Response(cached(cache, f"geo:{query.lower()}", GEOCODE_TTL_S, search))


class IncidentsView(APIView):
    throttle_classes = [IncidentThrottle]

    def get(self, request):
        s = IncidentQuerySerializer(data=request.query_params)
        s.is_valid(raise_exception=True)
        ids = s.validated_data["ids"]
        key = "inc:" + ",".join(sorted(ids))
        details = cache.get(key)
        if details is None:
            # A daily ceiling keeps the TomTom incident allowance (2,500 a month) from being spent
            # by any one client sending made-up ids (CONCUR note r5-f5); only provider calls count.
            day = datetime.now(UTC).strftime("%Y%m%d")
            if count_in_window(f"cap:incidents:{day}", 86_400) > settings.INCIDENT_DAILY_CAP:
                raise DailyLimitReached()
            with provider_client() as client:
                found = tomtom.incident_details(client, key=settings.TOMTOM_API_KEY, ids=ids,
                                                deadline=time.monotonic() + LOOKUP_DEADLINE_S)
            by_id = {i.id: i for i in found}
            details = [
                {"id": i, "available": True, "road": by_id[i].road, "description": by_id[i].description,
                 "where": by_id[i].where, "delay_s": by_id[i].delay_s}
                if i in by_id else {"id": i, "available": False, "description": "Details no longer available"}
                for i in ids
            ]
            cache.set(key, details, INCIDENT_TTL_S)
        return Response(details)


class RulesView(APIView):
    """The threshold table and load rules straight from domain/risk.py, so the "How risk is
    scored" dialog and the logic share one source (design §5)."""

    def get(self, request):
        def bands(table):
            return [{"from": lower, "level": level.name.lower()} for lower, level in reversed(table)]

        return Response({
            "wind_mph": bands(risk.WIND_MPH),
            "rain_in_hr": bands(risk.RAIN_IN_HR) + [{"above": risk.RAIN_NO_TRAVEL_ABOVE, "level": "no_travel"}],
            "snow_in_hr": bands(risk.SNOW_IN_HR) + [{"above": risk.SNOW_NO_TRAVEL_ABOVE, "level": "no_travel"}],
            "load": [{"gust_from": lo, "gust_below": hi, "over_lb": lb, "level": level.name.lower()}
                     for lo, hi, lb, level in risk.LOAD_RULES],
        })
