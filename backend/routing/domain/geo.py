"""Geometry — pure, no I/O: distance along a polyline, Douglas–Peucker simplify for the map, and the
ONE weather grid used for snapping, caching and the heatmap (plan T2).

Points are (lat, lon) tuples in degrees. The grid's cell size starts at 0.25° and coarsens in whole
0.25° steps until the de-duplicated set of weather locations (every checkpoint cell of every route ∪
the corridor cells within ~40 km of any route) fits the per-plan location budget."""

from __future__ import annotations

import math
from collections.abc import Sequence
from dataclasses import dataclass, field

Point = tuple[float, float]
Cell = tuple[int, int]

EARTH_RADIUS_MI = 3958.7613
KM_PER_MI = 1.609344
GRID_START_DEG = 0.25
GRID_STEP_DEG = 0.25
GRID_MAX_DEG = 5.0  # a stop for a runaway input; the US fits ≤ 400 cells long before this
CORRIDOR_KM = 40.0


def haversine_mi(a: Point, b: Point) -> float:
    lat1, lon1, lat2, lon2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 2 * EARTH_RADIUS_MI * math.asin(min(1.0, math.sqrt(h)))


def cumulative_miles(points: Sequence[Point]) -> list[float]:
    out = [0.0]
    for a, b in zip(points, points[1:]):
        out.append(out[-1] + haversine_mi(a, b))
    return out


def point_at_mile(points: Sequence[Point], cum: Sequence[float], mile: float) -> Point:
    """The point `mile` miles along the line (clamped to its ends), linear between vertices."""
    if mile <= 0:
        return points[0]
    if mile >= cum[-1]:
        return points[-1]
    lo, hi = 0, len(cum) - 1
    while hi - lo > 1:  # binary search for the vertex pair around `mile`
        mid = (lo + hi) // 2
        if cum[mid] <= mile:
            lo = mid
        else:
            hi = mid
    span = cum[hi] - cum[lo]
    t = (mile - cum[lo]) / span if span else 0.0
    (la, oa), (lb, ob) = points[lo], points[hi]
    return (la + (lb - la) * t, oa + (ob - oa) * t)


def _offset_deg(p: Point, a: Point, b: Point) -> float:
    """Distance in degrees from p to segment a–b, treating degrees as planar (display only)."""
    (y, x), (ay, ax), (by, bx) = p, a, b
    dy, dx = by - ay, bx - ax
    length2 = dx * dx + dy * dy
    if length2 == 0:
        return math.hypot(x - ax, y - ay)
    t = max(0.0, min(1.0, ((x - ax) * dx + (y - ay) * dy) / length2))
    return math.hypot(x - (ax + t * dx), y - (ay + t * dy))


def simplify(points: Sequence[Point], tolerance_deg: float) -> list[Point]:
    """Douglas–Peucker, iterative (a long route would exceed Python's recursion limit)."""
    if len(points) < 3:
        return list(points)
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        first, last = stack.pop()
        worst, worst_i = 0.0, -1
        for i in range(first + 1, last):
            d = _offset_deg(points[i], points[first], points[last])
            if d > worst:
                worst, worst_i = d, i
        if worst > tolerance_deg:
            keep[worst_i] = True
            stack.extend(((first, worst_i), (worst_i, last)))
    return [p for p, k in zip(points, keep) if k]


def cell_of(point: Point, size: float) -> Cell:
    return (math.floor(point[0] / size), math.floor(point[1] / size))


def cell_center(cell: Cell, size: float) -> Point:
    return ((cell[0] + 0.5) * size, (cell[1] + 0.5) * size)


@dataclass(frozen=True)
class WeatherGrid:
    size: float
    cells: tuple[Cell, ...]  # weather locations, sorted; a cell's index is its id in replies
    coarsened: bool  # True when the size grew past GRID_START_DEG to fit the budget
    index: dict[Cell, int] = field(default_factory=dict, compare=False)

    def center(self, i: int) -> Point:
        return cell_center(self.cells[i], self.size)


def _corridor_cells(route: Sequence[Point], size: float, radius_km: float) -> set[Cell]:
    cum = cumulative_miles(route)
    step_mi = min(radius_km, size * 111.0) / KM_PER_MI / 2  # dense enough that no gap opens
    radius_mi = radius_km / KM_PER_MI
    lat_reach = radius_km / 111.0
    out: set[Cell] = set()
    n = max(1, math.ceil(cum[-1] / step_mi))
    for k in range(n + 1):
        p = point_at_mile(route, cum, cum[-1] * k / n)
        out.add(cell_of(p, size))
        lon_reach = lat_reach / max(0.1, math.cos(math.radians(p[0])))
        lo, hi = cell_of((p[0] - lat_reach, p[1] - lon_reach), size), cell_of((p[0] + lat_reach, p[1] + lon_reach), size)
        for i in range(lo[0], hi[0] + 1):
            for j in range(lo[1], hi[1] + 1):
                if haversine_mi(p, cell_center((i, j), size)) <= radius_mi:
                    out.add((i, j))
    return out


def weather_grid(
    routes: Sequence[Sequence[Point]],
    checkpoints: Sequence[Sequence[Point]],
    *,
    max_locations: int,
    radius_km: float = CORRIDOR_KM,
) -> WeatherGrid:
    size = GRID_START_DEG
    while True:
        cells: set[Cell] = {cell_of(p, size) for route in checkpoints for p in route}
        for route in routes:
            cells |= _corridor_cells(route, size, radius_km)
        if len(cells) <= max_locations or size >= GRID_MAX_DEG:
            ordered = tuple(sorted(cells))
            return WeatherGrid(size, ordered, size > GRID_START_DEG, {c: i for i, c in enumerate(ordered)})
        size = round(size + GRID_STEP_DEG, 10)
