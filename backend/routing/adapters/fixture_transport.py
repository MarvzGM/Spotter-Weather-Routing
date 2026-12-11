"""PROVIDER_MODE=fixture: an httpx transport that answers from the recorded files in fixtures/, so
tests and end-to-end runs exercise the real adapter code without touching the network.

Weather is recorded for two cells over three days; any location and any window is served by
repeating those recorded hours in order, so every requested hour gets a real recorded reading."""

from __future__ import annotations

import json
from datetime import datetime, timedelta
from functools import lru_cache
from pathlib import Path
from urllib.parse import parse_qs

import httpx

FIXTURES = Path(__file__).resolve().parent / "fixtures"
NO_ROUTE_BELOW_LAT = 25.0  # Honolulu (21.3°N) is the recorded no-route origin


@lru_cache(maxsize=None)
def _load(name: str) -> dict:
    return json.loads((FIXTURES / f"{name}.json").read_text())


def _recorded(name: str) -> httpx.Response:
    data = _load(name)
    return httpx.Response(data["status"], json=data["body"])


def _weather(query: dict[str, list[str]]) -> httpx.Response:
    recorded = _load("weather_two_cells")["body"]
    lats = query["latitude"][0].split(",")
    starts = query["start_hour"][0].split(",")
    ends = query["end_hour"][0].split(",")
    out = []
    for i in range(len(lats)):
        src = recorded[i % len(recorded)]["hourly"]
        n = len(src["time"])
        t = datetime.fromisoformat(starts[min(i, len(starts) - 1)])
        end = datetime.fromisoformat(ends[min(i, len(ends) - 1)])
        hourly: dict[str, list] = {k: [] for k in src}
        k = 0
        while t <= end:
            hourly["time"].append(t.strftime("%Y-%m-%dT%H:%M"))
            for var in src:
                if var != "time":
                    hourly[var].append(src[var][k % n])
            t += timedelta(hours=1)
            k += 1
        out.append({"hourly": hourly})
    return httpx.Response(200, json=out if len(out) > 1 else out[0])


def _handler(request: httpx.Request) -> httpx.Response:
    path = request.url.path
    query = parse_qs(request.url.query.decode())
    if "/calculateRoute/" in path:
        origin_lat = float(path.split("/calculateRoute/")[1].split(",")[0])
        return _recorded("route_honolulu_chicago" if origin_lat < NO_ROUTE_BELOW_LAT else "route_chicago_denver")
    if "/search/2/search/" in path:
        return _recorded("search_chi")
    if path.endswith("/incidentDetails"):
        return _recorded("incidents_chicago_denver")
    if "open-meteo.com" in request.url.host:
        return _weather(query)
    return httpx.Response(404, json={"error": f"no fixture for {path}"})


def fixture_client() -> httpx.Client:
    return httpx.Client(transport=httpx.MockTransport(_handler))
