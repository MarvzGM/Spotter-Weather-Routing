"""The one reading → bytes rule shared by drive mode's `checkpoint_hours` and the heatmap frames:
level 0–4 with the load rules applied (5 = no forecast) and the main cause (0 none, 1 wind,
2 rain, 3 snow)."""

from __future__ import annotations

from routing.adapters.openmeteo import Reading
from routing.domain.risk import checkpoint_risk

NO_FORECAST = 5
CAUSE_BYTE = {"wind": 1, "rain": 2, "snow": 3}


class RiskBytes:
    """Memoised per plan: many cells and hours share the same reading."""

    def __init__(self, load_lb: int):
        self.load_lb = load_lb
        self._memo: dict[tuple[float, float, float] | None, tuple[int, int]] = {}

    def __call__(self, reading: Reading | None) -> tuple[int, int]:
        key = None if reading is None else (reading.gust_mph, reading.rain_in_hr, reading.snow_in_hr)
        if key not in self._memo:
            self._memo[key] = self._compute(reading)
        return self._memo[key]

    def _compute(self, reading: Reading | None) -> tuple[int, int]:
        if reading is None:
            return NO_FORECAST, 0
        risk = checkpoint_risk(gust_mph=reading.gust_mph, rain_in_hr=reading.rain_in_hr,
                               snow_in_hr=reading.snow_in_hr, load_lb=self.load_lb)
        return int(risk.level), next((CAUSE_BYTE[c] for c in risk.causes if c in CAUSE_BYTE), 0)
