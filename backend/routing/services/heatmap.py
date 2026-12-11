"""Heatmap frames for the 0–48 h slider (plan T5): every cell of the one weather grid × 49 hourly
frames from the departure's nearest hour, one level byte per cell per frame (base64). A null or
missing hour is NO_FORECAST, drawn grey-hatched — never as Low. Reads only already-fetched hours."""

from __future__ import annotations

import base64
from collections.abc import Mapping, Sequence
from datetime import UTC, datetime, timedelta
from typing import Any

from routing.adapters.openmeteo import HOUR_FMT, Hours, hour_key
from routing.domain.geo import Point
from routing.services.encoding import NO_FORECAST, RiskBytes

FRAMES = 49  # hours 0 … 48 from departure

__all__ = ["FRAMES", "NO_FORECAST", "build"]


def build(
    cells: Sequence[Point], hours_by_cell: Mapping[int, Hours], departure: datetime, *, load_lb: int, cell_deg: float
) -> dict[str, Any]:
    first = datetime.strptime(hour_key(departure), HOUR_FMT).replace(tzinfo=UTC)
    level_of = RiskBytes(load_lb)
    frames = []
    for k in range(FRAMES):
        key = (first + timedelta(hours=k)).strftime(HOUR_FMT)
        frame = bytes(level_of(hours_by_cell.get(i, {}).get(key))[0] for i in range(len(cells)))
        frames.append(base64.b64encode(frame).decode())
    return {
        "cell_deg": cell_deg,
        "cells": [[round(lat, 4), round(lon, 4)] for lat, lon in cells],
        "start": first.strftime(HOUR_FMT) + "Z",
        "hours": FRAMES,
        "frames": frames,
    }
