""""Leave later?" (plan T5): re-score the recommended route's checkpoints at +0 … +24 h in 2 h steps
from the hours already fetched — no extra provider call. An offset whose shifted checkpoints reach
an hour with no forecast is dropped, not scored. The suggestion is the earliest start that lowers
the worst level or the High-or-worse miles without making the other measure worse."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any

from routing.adapters.openmeteo import Hours, hour_key
from routing.domain.recommend import route_risk
from routing.domain.risk import Level, checkpoint_risk

OFFSETS_H = range(0, 25, 2)
HIGH_PLUS = (Level.HIGH, Level.SEVERE, Level.NO_TRAVEL)


@dataclass(frozen=True)
class Stop:
    mile: float
    cell: int  # index into hours_by_cell
    offset_s: float  # time from departure to this checkpoint, breaks included


def _score(stops: Sequence[Stop], hours_by_cell: Mapping[int, Hours], start: datetime, load_lb: int):
    levels = []
    for stop in stops:
        reading = hours_by_cell.get(stop.cell, {}).get(hour_key(start + timedelta(seconds=stop.offset_s)))
        if reading is None:
            return None  # an hour with no forecast: this offset cannot be scored
        levels.append(checkpoint_risk(gust_mph=reading.gust_mph, rain_in_hr=reading.rain_in_hr,
                                      snow_in_hr=reading.snow_in_hr, load_lb=load_lb).level)
    risk = route_risk([s.mile for s in stops], levels)
    return max(levels), sum(risk.miles_by_level[lv] for lv in HIGH_PLUS)


def suggest(
    stops: Sequence[Stop], hours_by_cell: Mapping[int, Hours], departure: datetime, *, load_lb: int
) -> dict[str, Any] | None:
    base = _score(stops, hours_by_cell, departure, load_lb)
    if base is None:
        return None
    base_worst, base_miles = base
    for offset in OFFSETS_H[1:]:
        scored = _score(stops, hours_by_cell, departure + timedelta(hours=offset), load_lb)
        if scored is None:
            continue
        worst, miles = scored
        if worst <= base_worst and miles <= base_miles and (worst < base_worst or miles < base_miles):
            return {"offset_h": offset, "level": worst.name.lower(), "miles_avoided": round(base_miles - miles, 1)}
    return None
