"""Route totals and the recommended route — pure, no I/O.

Each checkpoint's level covers the miles of its own segment, half the gap to each neighbour
(README choice 6), so "Severe miles" are real miles. Routes rank by (No-Travel miles, Severe miles,
High miles, mile-weighted average risk 0–4, travel time), lowest first (choice 7); a route with any
No-Travel mile is flagged, and when every route has one the least-bad is still returned with
`all_no_travel` set so the UI can warn."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass

from routing.domain.risk import Level

# Ties are judged on rounded values so float noise (0.1 + 0.2 vs 0.3) cannot pick a route.
MILES_DECIMALS = 2
AVG_DECIMALS = 3

REASONS = (
    "fewer_no_travel_miles",
    "fewer_severe_miles",
    "fewer_high_miles",
    "lower_average_risk",
    "shorter_travel_time",
)


@dataclass(frozen=True)
class RouteRisk:
    miles_by_level: dict[Level, float]
    avg_risk: float  # mile-weighted, 0 (all Low) … 4 (all No Travel)
    flags: tuple[str, ...]


@dataclass(frozen=True)
class Candidate:
    route_id: str
    risk: RouteRisk
    drive_s: float


@dataclass(frozen=True)
class Recommendation:
    recommended_id: str
    reason: str  # one of REASONS, "tie" or "only_route": the first key that separated the top two
    all_no_travel: bool


def segment_miles(positions: Sequence[float]) -> list[float]:
    """Miles each checkpoint covers, from checkpoint positions along the route (origin first)."""
    if any(b < a for a, b in zip(positions, positions[1:])):
        raise ValueError("checkpoint positions must be in route order")
    gaps = [b - a for a, b in zip(positions, positions[1:])]
    return [
        float((gaps[i - 1] if i > 0 else 0.0) / 2 + (gaps[i] if i < len(gaps) else 0.0) / 2)
        for i in range(len(positions))
    ]


def route_risk(positions: Sequence[float], levels: Sequence[Level]) -> RouteRisk:
    if len(positions) != len(levels):
        raise ValueError("need one level per checkpoint")
    miles_by_level = {level: 0.0 for level in Level}
    for miles, level in zip(segment_miles(positions), levels):
        miles_by_level[level] += miles
    total = sum(miles_by_level.values())
    avg = sum(int(level) * miles for level, miles in miles_by_level.items()) / total if total else 0.0
    flags = ("no_travel",) if miles_by_level[Level.NO_TRAVEL] > 0 else ()
    return RouteRisk(miles_by_level, avg, flags)


def ranking_key(candidate: Candidate) -> tuple[float, ...]:
    miles = candidate.risk.miles_by_level
    return (
        round(miles[Level.NO_TRAVEL], MILES_DECIMALS),
        round(miles[Level.SEVERE], MILES_DECIMALS),
        round(miles[Level.HIGH], MILES_DECIMALS),
        round(candidate.risk.avg_risk, AVG_DECIMALS),
        round(candidate.drive_s),
    )


def recommend(candidates: Sequence[Candidate]) -> Recommendation:
    if not candidates:
        raise ValueError("need at least one route")
    ranked = sorted(candidates, key=ranking_key)  # stable: a full tie keeps input order
    best = ranked[0]
    all_no_travel = all(c.risk.miles_by_level[Level.NO_TRAVEL] > 0 for c in candidates)
    if len(ranked) == 1:
        return Recommendation(best.route_id, "only_route", all_no_travel)
    best_key, runner_up_key = ranking_key(best), ranking_key(ranked[1])
    reason = next((REASONS[i] for i, (a, b) in enumerate(zip(best_key, runner_up_key)) if a != b), "tie")
    return Recommendation(best.route_id, reason, all_no_travel)
