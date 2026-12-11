"""Route summary from TomTom's sections and guidance (plan T3 `parse_sections`), on the recorded
Chicago → Denver answer, plus the route options the adapter returns."""

import json
from pathlib import Path

import pytest

from routing.adapters import tomtom

FIXTURES = Path(__file__).resolve().parent.parent / "routing" / "adapters" / "fixtures"


def _recorded_route(i=0):
    return json.loads((FIXTURES / "route_chicago_denver.json").read_text())["body"]["routes"][i]


def test_via_names_the_road_with_the_most_miles():
    summary = tomtom.parse_sections(_recorded_route())
    assert summary.via == "I-80"


def test_has_tolls_comes_from_toll_road_sections():
    route = _recorded_route()
    assert tomtom.parse_sections(route).has_tolls is True
    route = {**route, "sections": [s for s in route["sections"] if s["sectionType"] != "TOLL_ROAD"]}
    assert tomtom.parse_sections(route).has_tolls is False


def test_road_problems_are_counted_by_category_with_their_causes():
    summary = tomtom.parse_sections(_recorded_route())
    assert summary.problems == {"ROAD_WORK": 3}
    assert summary.problem_causes == {"ROAD_WORK": [3, 22]}


def test_incident_ids_are_the_full_ids_incident_details_accepts():
    ids = tomtom.parse_sections(_recorded_route()).incident_ids
    assert len(ids) == 3
    assert all(i.startswith(tomtom.INCIDENT_ID_PREFIX + "TTR") for i in ids)


def test_route_with_no_sections_has_no_tolls_or_problems():
    route = {**_recorded_route(), "sections": []}
    summary = tomtom.parse_sections(route)
    assert (summary.has_tolls, summary.problems, summary.incident_ids) == (False, {}, ())


def test_route_option_carries_points_instructions_and_traffic_delay():
    option = tomtom.route_option(_recorded_route())
    assert len(option.points) == 10761
    assert option.length_mi == pytest.approx(1618071 / 1609.344)
    assert option.travel_s == 49634
    assert option.instructions[0] == (0, 0)
    assert option.instructions[-1] == (1618071, 49634)
    offsets = [o for o, _ in option.instructions]
    assert offsets == sorted(offsets)
