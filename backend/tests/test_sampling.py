"""Checkpoints, ETAs, simplify, and the ONE weather grid (plan T2, AC4)."""

import pytest

from routing.domain.geo import (
    cell_of,
    cumulative_miles,
    haversine_mi,
    simplify,
    weather_grid,
)
from routing.domain.sampling import checkpoint_miles, drive_seconds_at, sample_route

CHICAGO = (41.8781, -87.6298)
DENVER = (39.7392, -104.9903)


# --- distance --------------------------------------------------------------------------------


def test_haversine_chicago_to_denver_is_about_920_miles():
    assert haversine_mi(CHICAGO, DENVER) == pytest.approx(920, rel=0.01)


def test_haversine_same_point_is_zero():
    assert haversine_mi(CHICAGO, CHICAGO) == 0


def test_cumulative_miles_add_up_along_the_line():
    pts = [(0.0, 0.0), (0.0, 1.0), (0.0, 2.0)]
    cum = cumulative_miles(pts)
    assert cum[0] == 0
    assert cum[1] == pytest.approx(cum[2] / 2)
    assert cum[2] == pytest.approx(haversine_mi((0, 0), (0, 2)))


# --- checkpoint spacing ----------------------------------------------------------------------


@pytest.mark.parametrize(
    "total, interval, expected",
    [
        (60, 25, [0, 25, 50, 60]),
        (50, 25, [0, 25, 50]),  # destination already on the grid: not doubled
        (8, 10, [0, 8]),  # short trip: origin and destination only
        (100.5, 50, [0, 50, 100, 100.5]),
    ],
)
def test_checkpoints_every_interval_including_origin_and_destination(total, interval, expected):
    assert checkpoint_miles(total, interval) == pytest.approx(expected)


@pytest.mark.parametrize("interval", [10, 25, 50])
def test_allowed_intervals_keep_every_gap_at_most_the_interval(interval):
    miles = checkpoint_miles(237.3, interval)
    gaps = [b - a for a, b in zip(miles, miles[1:])]
    assert max(gaps) <= interval
    assert miles[0] == 0 and miles[-1] == pytest.approx(237.3)


def test_checkpoint_spacing_rejects_a_non_positive_interval():
    with pytest.raises(ValueError):
        checkpoint_miles(100, 0)


# --- ETA from TomTom's per-instruction offsets -----------------------------------------------

M_PER_MI = 1609.344
# (routeOffsetInMeters, travelTimeInSeconds) — city streets first, then highway, so time is NOT
# proportional to distance.
INSTRUCTIONS = [(0, 0), (10 * M_PER_MI, 1800), (110 * M_PER_MI, 7200)]


def test_drive_time_interpolates_between_instruction_offsets():
    assert drive_seconds_at(5, INSTRUCTIONS) == pytest.approx(900)  # half of the slow first leg
    assert drive_seconds_at(60, INSTRUCTIONS) == pytest.approx(1800 + 2700)  # half of the fast leg


def test_drive_time_is_not_a_straight_distance_ratio():
    straight = 7200 * 55 / 110
    assert drive_seconds_at(55, INSTRUCTIONS) != pytest.approx(straight)


def test_drive_time_clamps_to_the_ends():
    assert drive_seconds_at(0, INSTRUCTIONS) == 0
    assert drive_seconds_at(200, INSTRUCTIONS) == 7200


def test_sample_route_places_checkpoints_on_the_line_with_drive_times():
    pts = [(0.0, 0.0), (0.0, 2.0)]  # about 138 mi along the equator
    total = cumulative_miles(pts)[-1]
    instr = [(0, 0), (total * M_PER_MI, total * 60)]  # 1 min per mile
    samples = sample_route(pts, instr, interval_mi=50)
    assert [round(s.mile, 6) for s in samples] == pytest.approx([0, 50, 100, total])
    assert samples[1].lat == pytest.approx(0, abs=1e-9)
    assert samples[1].lon == pytest.approx(2.0 * 50 / total, rel=1e-6)
    assert samples[1].drive_s == pytest.approx(50 * 60)
    assert samples[-1].lon == pytest.approx(2.0)


def test_sample_route_stretches_to_the_providers_road_length():
    # Straight segments between route points run a little short of the road; checkpoints use the
    # provider's length so miles per level add up to the route distance and offsets line up.
    pts = [(0.0, 0.0), (0.0, 2.0)]
    line = cumulative_miles(pts)[-1]
    road = line * 1.002
    instr = [(0, 0), (road * M_PER_MI, road * 60)]
    samples = sample_route(pts, instr, interval_mi=50, length_mi=road)
    assert samples[-1].mile == pytest.approx(road)
    assert samples[-1].lon == pytest.approx(2.0)
    assert samples[-1].drive_s == pytest.approx(road * 60)
    assert samples[1].lon == pytest.approx(2.0 * 50 / road, rel=1e-6)


# --- simplify (Douglas–Peucker)--------------------------------------------------------------


def test_simplify_drops_points_on_a_straight_line():
    pts = [(0.0, x / 10) for x in range(11)]
    assert simplify(pts, tolerance_deg=0.001) == [(0.0, 0.0), (0.0, 1.0)]


def test_simplify_keeps_a_real_bend():
    pts = [(0.0, 0.0), (0.0, 0.5), (0.5, 1.0), (0.0, 1.5), (0.0, 2.0)]
    out = simplify(pts, tolerance_deg=0.01)
    assert (0.5, 1.0) in out
    assert out[0] == pts[0] and out[-1] == pts[-1]


def test_simplify_handles_long_lines_without_recursion_limits():
    pts = [(0.0001 * (i % 2), i * 0.001) for i in range(20_000)]
    out = simplify(pts, tolerance_deg=0.01)
    assert out[0] == pts[0] and out[-1] == pts[-1]


# --- the one weather grid --------------------------------------------------------------------


def test_cell_of_snaps_to_the_grid():
    assert cell_of((41.88, -87.63), 0.25) == (167, -351)
    assert cell_of((41.88, -87.63), 0.5) == (83, -176)


def _line(a, b, n=200):
    return [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n + 1)]


def _via(*stops):
    out = []
    for a, b in zip(stops, stops[1:]):
        out.extend(_line(a, b)[:-1])
    out.append(stops[-1])
    return out


LA, NYC = (34.05, -118.24), (40.71, -74.01)
COAST_TO_COAST = [
    _via(LA, (35.20, -111.65), (35.08, -106.65), (35.47, -97.52), (38.63, -90.20), (39.96, -83.00), NYC),
    _via(LA, (36.17, -115.14), (39.74, -104.99), (41.26, -95.93), (41.88, -87.63), (41.50, -81.69), NYC),
    _via(LA, (33.45, -112.07), (32.78, -96.80), (35.15, -90.05), (36.16, -86.78), (38.91, -77.04), NYC),
]


def _checkpoints(routes, interval=10):
    out = []
    for pts in routes:
        cum = cumulative_miles(pts)
        instr = [(0, 0), (cum[-1] * M_PER_MI, cum[-1] * 60)]
        out.append([(s.lat, s.lon) for s in sample_route(pts, instr, interval_mi=interval)])
    return out


def test_coast_to_coast_grid_stays_within_400_locations():
    grid = weather_grid(COAST_TO_COAST, _checkpoints(COAST_TO_COAST), max_locations=400)
    assert len(grid.cells) <= 400
    assert grid.coarsened is True
    assert grid.size > 0.25
    assert (grid.size / 0.25) == pytest.approx(round(grid.size / 0.25))  # whole 0.25° steps


def test_checkpoint_cells_are_a_subset_of_the_grid():
    checkpoints = _checkpoints(COAST_TO_COAST)
    grid = weather_grid(COAST_TO_COAST, checkpoints, max_locations=400)
    for route in checkpoints:
        for point in route:
            assert cell_of(point, grid.size) in grid.index


def test_short_trip_keeps_the_finest_grid():
    route = [_line(CHICAGO, (41.60, -86.25), 50)]
    grid = weather_grid(route, _checkpoints(route), max_locations=400)
    assert grid.size == 0.25
    assert grid.coarsened is False


def test_corridor_reaches_about_40_km_beside_the_route():
    # Route along 40.1°N. Cell rows (0.25°): 159 centre 39.875 (25 km away) and 161 centre 40.375
    # (31 km) are inside 40 km; 158 centre 39.625 (53 km) and 162 centre 40.625 (58 km) are not.
    route = [_line((40.1, -100.0), (40.1, -98.0), 100)]
    grid = weather_grid(route, _checkpoints(route), max_locations=400)
    rows = {i for i, _ in grid.cells}
    assert rows == {159, 160, 161}


def test_grid_cells_are_unique_and_indexed_in_order():
    grid = weather_grid(COAST_TO_COAST, _checkpoints(COAST_TO_COAST), max_locations=400)
    assert len(set(grid.cells)) == len(grid.cells)
    assert all(grid.index[c] == i for i, c in enumerate(grid.cells))
    assert grid.center(0) == pytest.approx(
        ((grid.cells[0][0] + 0.5) * grid.size, (grid.cells[0][1] + 0.5) * grid.size)
    )
