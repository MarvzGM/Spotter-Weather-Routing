"""Plan a trip: routes → checkpoints with ETAs → weather from the one grid → risk → recommendation
(plan T4). Stateless: nothing is saved; the reply carries everything the screens and drive mode need.

Adapters arrive as plain functions in `Providers`, so the use case is testable with fakes and only
the adapters touch the network. One overall planner deadline (20 s) bounds routing and weather."""

from __future__ import annotations

import base64
import time
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from routing.adapters import openmeteo, tomtom
from routing.adapters.cache import CellKey
from routing.adapters.openmeteo import Hours, Reading
from routing.domain.geo import Point, cell_center, cell_of, simplify, weather_grid
from routing.domain.hos import elapsed_with_breaks
from routing.domain.recommend import Candidate, recommend, route_risk
from routing.domain.risk import Level, checkpoint_risk
from routing.domain.sampling import sample_route
from routing.errors import HorizonExceeded, NoRoute, ProviderTimeout
from routing.services import departure_advisor, heatmap
from routing.services.encoding import RiskBytes

PLANNER_DEADLINE_S = 20.0
MAX_WEATHER_LOCATIONS = 400
MAX_GEOMETRY_POINTS = 500
LEVEL_NAMES = {level: level.name.lower() for level in Level}

WeatherResult = tuple[dict[CellKey, Hours], float | None]


@dataclass(frozen=True)
class TripInputs:
    origin: Point
    destination: Point
    departure: datetime  # timezone-aware
    load_lb: int
    interval_mi: int
    hos: bool


@dataclass(frozen=True)
class Providers:
    routes: Callable[[TripInputs, float], list[tomtom.RouteOption]]
    weather: Callable[[dict[CellKey, tuple[datetime, datetime]], float], WeatherResult]
    zone_at: Callable[[float, float], str]


# --- encoding ---------------------------------------------------------------------------------


def encode_checkpoint_hours(
    cells: Sequence[Point], hours_by_cell: Mapping[int, Hours], start: datetime, n_hours: int, *, load_lb: int
) -> dict[str, Any]:
    """Drive mode's data: per checkpoint cell, two bytes per UTC hour from `start` — the risk level
    with the load rules (0–4, 5 = no forecast) and the main cause (0 none, 1 wind, 2 rain, 3 snow)."""
    keys = [(start + timedelta(hours=k)).strftime(openmeteo.HOUR_FMT) for k in range(n_hours)]
    risk_bytes = RiskBytes(load_lb)
    data = []
    for i in range(len(cells)):
        hours = hours_by_cell.get(i, {})
        out = bytearray()
        for key in keys:
            out.extend(risk_bytes(hours.get(key)))
        data.append(base64.b64encode(bytes(out)).decode())
    return {
        "start": start.strftime(openmeteo.HOUR_FMT) + "Z",
        "hours": n_hours,
        "cells": [[round(lat, 4), round(lon, 4)] for lat, lon in cells],
        "data": data,
    }


def _reasons(reading: Reading, causes: Sequence[str], load_lb: int) -> list[str]:
    words = {
        "wind": f"Wind gusts {reading.gust_mph:.0f} mph",
        "rain": f"Rain {reading.rain_in_hr:.2f} in/hr",
        "snow": f"Snow {reading.snow_in_hr:.1f} in/hr",
        "load": f"{load_lb:,} lb load in strong wind",
    }
    return [words[c] for c in causes]


def _geometry(points: Sequence[Point]) -> list[list[float]]:
    tolerance = 0.001  # about 110 m: finer than the map draws at route zoom
    line = simplify(points, tolerance)
    while len(line) > MAX_GEOMETRY_POINTS:
        tolerance *= 2
        line = simplify(points, tolerance)
    return [[round(lat, 5), round(lon, 5)] for lat, lon in line]


def _iso(t: datetime) -> str:
    return t.astimezone(UTC).isoformat().replace("+00:00", "Z")


# --- the use case -----------------------------------------------------------------------------


def plan_trip(
    inputs: TripInputs,
    providers: Providers,
    *,
    now: datetime,
    clock: Callable[[], float] = time.monotonic,
    deadline_s: float = PLANNER_DEADLINE_S,
) -> dict[str, Any]:
    deadline = clock() + deadline_s
    options = providers.routes(inputs, deadline)
    if not options:
        raise NoRoute()
    elapsed = elapsed_with_breaks if inputs.hos else (lambda s: s)
    last_hour = openmeteo.last_allowed_hour(now)
    notes: list[dict[str, str]] = []

    candidates = []  # (option, samples, etas) for routes whose arrival is inside the forecast
    for option in options:
        samples = sample_route(option.points, option.instructions, interval_mi=inputs.interval_mi,
                               length_mi=option.length_mi)
        etas = [inputs.departure + timedelta(seconds=elapsed(s.drive_s)) for s in samples]
        if openmeteo.floor_hour(etas[-1] + timedelta(minutes=30)) > last_hour:
            notes.append({"code": "route_past_forecast", "message": "A route that ends after the last forecast hour was left out."})
            continue
        candidates.append((option, samples, etas))
    if not candidates:
        raise HorizonExceeded()

    arrival = max(etas[-1] for _, _, etas in candidates)
    start, end = openmeteo.window(inputs.departure, arrival, now)
    grid = weather_grid(
        [o.points for o, _, _ in candidates],
        [[(s.lat, s.lon) for s in samples] for _, samples, _ in candidates],
        max_locations=MAX_WEATHER_LOCATIONS,
    )
    if grid.coarsened:
        notes.append({"code": "grid_coarsened", "message": f"Weather is read on a {grid.size:g}° grid so the whole corridor fits the free forecast budget."})
    if clock() >= deadline:
        raise ProviderTimeout("Planning ran out of time.")
    cell_keys = [((grid.size, c), cell_center(c, grid.size)) for c in grid.cells]
    hours_by_key, oldest_ts = providers.weather({k: (start, end) for k in cell_keys}, deadline)
    hours_by_grid = {grid.index[k[0][1]]: hours_by_key.get(k, {}) for k in cell_keys}

    routes_out, scored, stops_of_route = [], [], {}
    for k, (option, samples, etas) in enumerate(candidates):
        checkpoints, levels, no_forecast = [], [], False
        for s, eta in zip(samples, etas):
            g = grid.index[cell_of((s.lat, s.lon), grid.size)]
            reading = hours_by_grid[g].get(openmeteo.hour_key(eta))
            if reading is None:
                no_forecast = True
                break
            risk = checkpoint_risk(gust_mph=reading.gust_mph, rain_in_hr=reading.rain_in_hr,
                                   snow_in_hr=reading.snow_in_hr, load_lb=inputs.load_lb)
            levels.append(risk.level)
            checkpoints.append({
                "mile": round(s.mile, 1), "lat": round(s.lat, 5), "lon": round(s.lon, 5), "eta": _iso(eta),
                "tz": providers.zone_at(round(s.lat, 3), round(s.lon, 3)), "cell": g,
                "gust_mph": reading.gust_mph, "wind_mph": reading.wind_mph,
                "rain_in_hr": round(reading.rain_in_hr, 3), "snow_in_hr": reading.snow_in_hr,
                "level": LEVEL_NAMES[risk.level], "reasons": _reasons(reading, risk.causes, inputs.load_lb),
            })
        if no_forecast:
            notes.append({"code": "route_no_forecast", "message": "A route with a checkpoint hour that has no forecast was left out."})
            continue
        risk_totals = route_risk([s.mile for s in samples], levels)
        route_id = f"r{k + 1}"
        stops_of_route[route_id] = [
            departure_advisor.Stop(s.mile, cp["cell"], (eta - inputs.departure).total_seconds())
            for s, eta, cp in zip(samples, etas, checkpoints)
        ]
        travel_s = (etas[-1] - inputs.departure).total_seconds()
        scored.append(Candidate(route_id, risk_totals, travel_s))
        summary = option.summary
        routes_out.append({
            "id": route_id, "name": f"Route {'ABC'[k]}", "distance_mi": round(option.length_mi, 1),
            "drive_s": option.travel_s, "trip_s": travel_s, "arrival": _iso(etas[-1]),
            "miles_by_level": {LEVEL_NAMES[lv]: round(m, 2) for lv, m in risk_totals.miles_by_level.items()},
            "avg_risk": round(risk_totals.avg_risk, 3), "flags": list(risk_totals.flags),
            "summary": {"via": summary.via, "has_tolls": summary.has_tolls, "problems": summary.problems,
                        "problem_causes": summary.problem_causes, "traffic_delay_s": option.traffic_delay_s,
                        "incident_ids": list(summary.incident_ids)},
            "geometry": _geometry(option.points), "checkpoints": checkpoints,
        })
    if not routes_out:
        raise HorizonExceeded()

    pick = recommend(scored)
    # Checkpoint cells are numbered only for the routes kept, so drive mode's list has no orphans.
    ch_index: dict[int, int] = {}
    for route in routes_out:
        for cp in route["checkpoints"]:
            cp["cell"] = ch_index.setdefault(cp["cell"], len(ch_index))
    ch_cells = [grid.center(g) for g in ch_index]
    checkpoint_hours = encode_checkpoint_hours(
        ch_cells, {i: hours_by_grid[g] for g, i in ch_index.items()}, start,
        int((end - start).total_seconds() // 3600) + 1, load_lb=inputs.load_lb,
    )
    return {
        "routes": routes_out,
        "recommended_id": pick.recommended_id,
        "reason": pick.reason,
        "all_no_travel": pick.all_no_travel,
        "advisor": departure_advisor.suggest(stops_of_route[pick.recommended_id], hours_by_grid,
                                             inputs.departure, load_lb=inputs.load_lb),
        "checkpoint_hours": checkpoint_hours,
        "heatmap": heatmap.build([grid.center(i) for i in range(len(grid.cells))], hours_by_grid,
                                 inputs.departure, load_lb=inputs.load_lb, cell_deg=grid.size),
        "notes": notes,
        "planned_at": _iso(now),
        "forecast_at": _iso(datetime.fromtimestamp(oldest_ts, UTC)) if oldest_ts is not None else _iso(now),
    }
