"""Per-checkpoint weather risk — pure, no I/O.

The brief's table read half-open with the lower bound inclusive (README choice 2), the checkpoint
level is the worst of wind / rain / snow (choice 4), then the load rules may raise it, never lower
it (choice 5, applied literally). Wind is the gust speed (choice 3); rain is rain + showers
(choice 10, summed by the caller)."""

from __future__ import annotations

import math
from dataclasses import dataclass
from enum import IntEnum


class Level(IntEnum):
    LOW = 0
    MODERATE = 1
    HIGH = 2
    SEVERE = 3
    NO_TRAVEL = 4


# (lower bound, level) pairs, highest first; a value takes the first level whose bound it reaches.
# Rain and snow Severe include their upper end (1.00 / 3.0), so No Travel starts just above it.
WIND_MPH = ((55.0, Level.NO_TRAVEL), (45.0, Level.SEVERE), (35.0, Level.HIGH), (25.0, Level.MODERATE))
RAIN_IN_HR = ((0.50, Level.SEVERE), (0.25, Level.HIGH), (0.10, Level.MODERATE))
RAIN_NO_TRAVEL_ABOVE = 1.00
SNOW_IN_HR = ((2.0, Level.SEVERE), (1.0, Level.HIGH), (0.5, Level.MODERATE))
SNOW_NO_TRAVEL_ABOVE = 3.0

# Load rules (brief): 45–54 mph with more than 30,000 lb → No Travel; 35–44 mph with more than
# 40,000 lb → Severe. "≥ 55 mph → No Travel for any load" is already the wind table's top row.
LOAD_RULES = (
    (45.0, 55.0, 30_000, Level.NO_TRAVEL),
    (35.0, 45.0, 40_000, Level.SEVERE),
)

CAUSE_ORDER = ("wind", "rain", "snow")


@dataclass(frozen=True)
class CheckpointRisk:
    level: Level
    causes: tuple[str, ...]  # what set the level, e.g. ("wind", "load"); empty when Low


def _checked(value: float) -> float:
    if not math.isfinite(value) or value < 0:
        raise ValueError(f"weather reading must be a finite number ≥ 0, got {value!r}")
    return value


def _from_bounds(value: float, bounds: tuple[tuple[float, Level], ...]) -> Level:
    for lower, level in bounds:
        if value >= lower:
            return level
    return Level.LOW


def wind_level(gust_mph: float) -> Level:
    return _from_bounds(_checked(gust_mph), WIND_MPH)


def rain_level(rain_in_hr: float) -> Level:
    if _checked(rain_in_hr) > RAIN_NO_TRAVEL_ABOVE:
        return Level.NO_TRAVEL
    return _from_bounds(rain_in_hr, RAIN_IN_HR)


def snow_level(snow_in_hr: float) -> Level:
    if _checked(snow_in_hr) > SNOW_NO_TRAVEL_ABOVE:
        return Level.NO_TRAVEL
    return _from_bounds(snow_in_hr, SNOW_IN_HR)


def load_rule_level(gust_mph: float, load_lb: float) -> Level:
    """The level a load rule sets for this gust and cargo weight, or Low when none applies."""
    for low, high, over_lb, level in LOAD_RULES:
        if low <= gust_mph < high and load_lb > over_lb:
            return level
    return Level.LOW


def checkpoint_risk(*, gust_mph: float, rain_in_hr: float, snow_in_hr: float, load_lb: float) -> CheckpointRisk:
    by_cause = {
        "wind": wind_level(gust_mph),
        "rain": rain_level(rain_in_hr),
        "snow": snow_level(snow_in_hr),
    }
    level = max(by_cause.values())
    causes = tuple(c for c in CAUSE_ORDER if level > Level.LOW and by_cause[c] == level)

    load_level = load_rule_level(gust_mph, load_lb)
    if load_level > level:
        return CheckpointRisk(load_level, ("wind", "load"))
    if load_level == level and level > Level.LOW:
        extra = () if "wind" in causes else ("wind",)
        causes = causes + extra + ("load",)
    return CheckpointRisk(level, causes)
