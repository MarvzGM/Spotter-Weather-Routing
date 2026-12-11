"""Checkpoints along a route and the driving time to each — pure (plan T2, README choices 1 and 8).

Checkpoints fall every N miles (10 / 25 / 50) from the origin, plus the destination. The driving
time to a checkpoint is interpolated between TomTom's per-instruction (route offset, travel time)
pairs, so slow city miles and fast highway miles each keep their own pace."""

from __future__ import annotations

from bisect import bisect_right
from collections.abc import Sequence
from dataclasses import dataclass

from routing.domain.geo import Point, cumulative_miles, point_at_mile

M_PER_MI = 1609.344
END_EPSILON_MI = 1e-6  # a destination this close to the last grid mark is that mark


@dataclass(frozen=True)
class Sample:
    mile: float
    lat: float
    lon: float
    drive_s: float  # driving time from departure, before any hours-of-service break


def checkpoint_miles(total_mi: float, interval_mi: float) -> list[float]:
    if interval_mi <= 0:
        raise ValueError("checkpoint interval must be positive")
    miles = []
    k = 0
    while k * interval_mi < total_mi - END_EPSILON_MI:
        miles.append(k * interval_mi)
        k += 1
    miles.append(total_mi)
    return miles


def drive_seconds_at(mile: float, instructions: Sequence[tuple[float, float]]) -> float:
    """Driving seconds to `mile`, from (routeOffsetInMeters, travelTimeInSeconds) pairs in order."""
    meters = mile * M_PER_MI
    offsets = [o for o, _ in instructions]
    if meters <= offsets[0]:
        return float(instructions[0][1])
    if meters >= offsets[-1]:
        return float(instructions[-1][1])
    i = bisect_right(offsets, meters) - 1
    (o0, t0), (o1, t1) = instructions[i], instructions[i + 1]
    return t0 + (t1 - t0) * (meters - o0) / (o1 - o0) if o1 > o0 else float(t0)


def sample_route(
    points: Sequence[Point],
    instructions: Sequence[tuple[float, float]],
    *,
    interval_mi: float,
    length_mi: float | None = None,
) -> list[Sample]:
    """Checkpoints along `points`. With `length_mi` (the provider's road length), miles are measured
    on that scale: straight segments between route points run slightly short of the road, and the
    instruction offsets and the route distance are both on the provider's scale."""
    cum = cumulative_miles(points)
    total = length_mi if length_mi is not None else cum[-1]
    scale = cum[-1] / total if total else 1.0
    out = []
    for mile in checkpoint_miles(total, interval_mi):
        lat, lon = point_at_mile(points, cum, mile * scale)
        out.append(Sample(mile, lat, lon, drive_seconds_at(mile, instructions)))
    return out
