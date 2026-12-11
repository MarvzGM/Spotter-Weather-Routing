"""Record live provider answers into routing/adapters/fixtures/ for tests and PROVIDER_MODE=fixture.

Run by hand when a fixture needs refreshing:  uv run python scripts/record_fixtures.py
Reads TOMTOM_API_KEY from backend/.env; the key is sent in the query and never written to a file."""

from __future__ import annotations

import json
import os
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "routing" / "adapters" / "fixtures"
TOMTOM = "https://api.tomtom.com"
INCIDENT_ID_PREFIX = "TTI-907082b2-ffb5-46a6-89d7-6216101bab09-"


def _key() -> str:
    for line in (ROOT / ".env").read_text().splitlines():
        if line.startswith("TOMTOM_API_KEY="):
            return line.split("=", 1)[1].strip()
    return os.environ["TOMTOM_API_KEY"]


def _save(name: str, status: int, body: object) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f"{name}.json").write_text(json.dumps({"status": status, "body": body}, separators=(",", ":")) + "\n")
    print(f"{name}: HTTP {status}")


def _route(client: httpx.Client, key: str, name: str, a: tuple[float, float], b: tuple[float, float]) -> None:
    depart = (datetime.now(UTC) + timedelta(hours=2)).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    params = [
        ("key", key),
        ("travelMode", "truck"),
        ("vehicleWeight", str(round((38_000 + 35_000) * 0.4536))),
        ("vehicleCommercial", "true"),
        ("maxAlternatives", "2"),
        ("alternativeType", "anyRoute"),
        ("departAt", depart),
        ("traffic", "true"),
        ("instructionsType", "tagged"),
        ("sectionType", "tollRoad"),
        ("sectionType", "traffic"),
    ]
    url = f"{TOMTOM}/routing/1/calculateRoute/{a[0]},{a[1]}:{b[0]},{b[1]}/json"
    r = client.get(url, params=params)
    _save(name, r.status_code, r.json())


def main() -> int:
    key = _key()
    with httpx.Client(timeout=20) as client:
        _route(client, key, "route_chicago_denver", (41.8781, -87.6298), (39.7392, -104.9903))
        _route(client, key, "route_honolulu_chicago", (21.3069, -157.8583), (41.8781, -87.6298))
        r = client.get(
            f"{TOMTOM}/search/2/search/Chi.json",
            params={"key": key, "typeahead": "true", "countrySet": "US", "limit": "6"},
        )
        _save("search_chi", r.status_code, r.json())
        r = client.get(
            "https://api.open-meteo.com/v1/forecast",
            params={
                "latitude": "41.875,39.625",
                "longitude": "-87.625,-104.875",
                "hourly": "wind_gusts_10m,wind_speed_10m,rain,showers,snowfall",
                "wind_speed_unit": "mph",
                "precipitation_unit": "inch",
                "timezone": "GMT",
                "forecast_days": "3",
            },
        )
        _save("weather_two_cells", r.status_code, r.json())
        routes = json.loads((OUT / "route_chicago_denver.json").read_text())["body"]["routes"]
        # Incident Details wants the full TTI id; a route section carries only its TTR event id
        # (probe 2026-12-11: bare event ids return null, the prefixed form resolves).
        ids = [INCIDENT_ID_PREFIX + s["eventId"] for s in routes[0]["sections"] if s.get("eventId")][:3]
        fields = "{incidents{type,properties{id,iconCategory,magnitudeOfDelay,events{description,code},from,to,delay,roadNumbers}}}"
        r = client.get(
            f"{TOMTOM}/traffic/services/5/incidentDetails",
            params={"key": key, "ids": ",".join(ids), "fields": fields, "language": "en-US"},
        )
        _save("incidents_chicago_denver", r.status_code, r.json())
    return 0


if __name__ == "__main__":
    sys.exit(main())
