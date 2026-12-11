"""TomTom adapter: truck routes with toll and traffic sections, US place search, and incident
details (plan T3). Only this module knows TomTom's URLs and JSON shapes."""

from __future__ import annotations

import time
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import datetime
from urllib.parse import quote

import httpx

from routing.adapters.http import Clock, RetryBudget, get_json
from routing.errors import NoRoute, ProviderError

BASE = "https://api.tomtom.com"
TARE_LB = 35_000  # stated tractor + 53 ft trailer weight (README choice 12)
KG_PER_LB = 0.4536
M_PER_MI = 1609.344
# Incident Details wants the full TTI id; a route's traffic section carries only its TTR event id.
# Probe 2026-12-11: the bare event id returns null, this prefix + event id resolves.
INCIDENT_ID_PREFIX = "TTI-907082b2-ffb5-46a6-89d7-6216101bab09-"
INCIDENT_FIELDS = "{incidents{type,properties{id,iconCategory,magnitudeOfDelay,events{description,code},from,to,delay,roadNumbers}}}"


@dataclass(frozen=True)
class RouteSummary:
    via: str | None  # the road with the most miles, e.g. "I-80"
    has_tolls: bool
    problems: dict[str, int]  # road-problem counts by TomTom simpleCategory
    problem_causes: dict[str, list[int]]  # TEC main cause codes seen per category
    incident_ids: tuple[str, ...]


@dataclass(frozen=True)
class RouteOption:
    points: list[tuple[float, float]]
    length_mi: float
    travel_s: float
    traffic_delay_s: float
    instructions: list[tuple[float, float]]  # (routeOffsetInMeters, travelTimeInSeconds), in order
    summary: RouteSummary = field(compare=False)


@dataclass(frozen=True)
class Place:
    name: str
    address: str
    kind: str  # "city" or "place"
    lat: float
    lon: float


@dataclass(frozen=True)
class Incident:
    id: str
    road: str | None
    description: str
    where: str
    delay_s: float | None


def parse_sections(route: dict) -> RouteSummary:
    sections = route.get("sections", [])
    instructions = route.get("guidance", {}).get("instructions", [])
    miles_by_road: dict[str, float] = defaultdict(float)
    for here, nxt in zip(instructions, instructions[1:]):
        roads = here.get("roadNumbers") or []
        if roads:
            road = roads[0].split(" ")[0]  # "I-80 W" → "I-80"
            miles_by_road[road] += nxt["routeOffsetInMeters"] - here["routeOffsetInMeters"]
    via = max(miles_by_road, key=miles_by_road.__getitem__) if miles_by_road else None

    traffic = [s for s in sections if s.get("sectionType") == "TRAFFIC"]
    problems = Counter(s.get("simpleCategory", "OTHER") for s in traffic)
    causes: dict[str, list[int]] = {}
    for s in traffic:
        seen = causes.setdefault(s.get("simpleCategory", "OTHER"), [])
        for cause in s.get("tec", {}).get("causes", []):
            code = cause.get("mainCauseCode")
            if code is not None and code not in seen:
                seen.append(code)
    return RouteSummary(
        via=via,
        has_tolls=any(s.get("sectionType") == "TOLL_ROAD" for s in sections),
        problems=dict(problems),
        problem_causes=causes,
        incident_ids=tuple(INCIDENT_ID_PREFIX + s["eventId"] for s in traffic if s.get("eventId")),
    )


def route_option(route: dict) -> RouteOption:
    s = route["summary"]
    points = [(p["latitude"], p["longitude"]) for leg in route["legs"] for p in leg["points"]]
    instructions = [(i["routeOffsetInMeters"], i["travelTimeInSeconds"]) for i in route["guidance"]["instructions"]]
    end = (s["lengthInMeters"], s["travelTimeInSeconds"])
    if not instructions or instructions[0] != (0, 0):
        instructions.insert(0, (0, 0))
    if instructions[-1] != end:
        instructions.append(end)
    return RouteOption(
        points=points,
        length_mi=s["lengthInMeters"] / M_PER_MI,
        travel_s=s["travelTimeInSeconds"],
        traffic_delay_s=s.get("trafficDelayInSeconds", 0),
        instructions=instructions,
        summary=parse_sections(route),
    )


def _depart_at(departure: datetime, now: datetime) -> str:
    """A departure at or before now is sent as `now` (README choice 13)."""
    if departure <= now:
        return "now"
    return departure.astimezone(now.tzinfo).strftime("%Y-%m-%dT%H:%M:%SZ")


def route_options(
    client: httpx.Client,
    *,
    key: str,
    origin: tuple[float, float],
    destination: tuple[float, float],
    departure: datetime,
    load_lb: float,
    now: datetime,
    deadline: float,
    budget: RetryBudget,
    clock: Clock = time.monotonic,
) -> list[RouteOption]:
    params = [
        ("key", key),
        ("travelMode", "truck"),
        ("vehicleWeight", str(round((load_lb + TARE_LB) * KG_PER_LB))),
        ("vehicleCommercial", "true"),
        ("maxAlternatives", "2"),
        ("alternativeType", "anyRoute"),
        ("departAt", _depart_at(departure, now)),
        ("traffic", "true"),
        ("instructionsType", "tagged"),
        ("sectionType", "tollRoad"),
        ("sectionType", "traffic"),
    ]
    url = f"{BASE}/routing/1/calculateRoute/{origin[0]},{origin[1]}:{destination[0]},{destination[1]}/json"
    try:
        body = get_json(client, url, params, deadline=deadline, budget=budget, clock=clock)
    except httpx.HTTPStatusError as exc:
        if "NO_ROUTE_FOUND" in exc.response.text:
            raise NoRoute() from exc
        raise ProviderError(f"Routing failed (HTTP {exc.response.status_code}).") from exc
    return [route_option(r) for r in body.get("routes", [])]


def search_places(
    client: httpx.Client, *, key: str, query: str, deadline: float, clock: Clock = time.monotonic, limit: int = 6
) -> list[Place]:
    params = {"key": key, "typeahead": "true", "countrySet": "US", "limit": str(limit)}
    try:
        body = get_json(client, f"{BASE}/search/2/search/{quote(query, safe='')}.json", params,
                        deadline=deadline, budget=RetryBudget(1), clock=clock)
    except httpx.HTTPStatusError as exc:
        raise ProviderError(f"Place search failed (HTTP {exc.response.status_code}).") from exc
    places = []
    for r in body.get("results", []):
        address = r.get("address", {})
        line = address.get("freeformAddress", "")
        city = r.get("type") == "Geography"
        name = line if city else (r.get("poi", {}).get("name") or line)
        places.append(Place(name.split(",")[0] if city else name, line, "city" if city else "place",
                            r["position"]["lat"], r["position"]["lon"]))
    return places


def incident_details(
    client: httpx.Client, *, key: str, ids: list[str], deadline: float, clock: Clock = time.monotonic
) -> list[Incident]:
    params = {"key": key, "ids": ",".join(ids), "fields": INCIDENT_FIELDS, "language": "en-US"}
    try:
        body = get_json(client, f"{BASE}/traffic/services/5/incidentDetails", params,
                        deadline=deadline, budget=RetryBudget(1), clock=clock)
    except httpx.HTTPStatusError as exc:
        raise ProviderError(f"Incident details failed (HTTP {exc.response.status_code}).") from exc
    out = []
    for item in body.get("incidents") or []:
        if not item:  # an id TomTom no longer knows comes back as null
            continue
        p = item.get("properties", {})
        roads = p.get("roadNumbers") or []
        events = "; ".join(e.get("description", "") for e in p.get("events") or [] if e.get("description"))
        out.append(Incident(p.get("id", ""), roads[0] if roads else None, events or "Road problem",
                            f"{p.get('from', '')} to {p.get('to', '')}".strip(), p.get("delay")))
    return out
