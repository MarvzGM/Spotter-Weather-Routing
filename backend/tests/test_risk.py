"""Risk levels per checkpoint: the brief's table, read half-open (choice 2), worst-of (choice 4),
then the load rules raise but never lower (choice 5). Every edge is pinned on both sides."""

import pytest

from routing.domain.risk import Level, checkpoint_risk, rain_level, snow_level, wind_level

L, M, H, S, N = Level.LOW, Level.MODERATE, Level.HIGH, Level.SEVERE, Level.NO_TRAVEL


@pytest.mark.parametrize(
    "gust, expected",
    [(0, L), (24.99, L), (25, M), (34.99, M), (35, H), (44.99, H), (45, S), (54.99, S), (55, N), (90, N)],
)
def test_wind_level_edges(gust, expected):
    assert wind_level(gust) is expected


@pytest.mark.parametrize(
    "rain, expected",
    [(0, L), (0.0999, L), (0.10, M), (0.2499, M), (0.25, H), (0.4999, H), (0.50, S), (1.00, S), (1.0001, N)],
)
def test_rain_level_edges(rain, expected):
    assert rain_level(rain) is expected


@pytest.mark.parametrize(
    "snow, expected",
    [(0, L), (0.49, L), (0.5, M), (0.99, M), (1.0, H), (1.99, H), (2.0, S), (3.0, S), (3.0001, N)],
)
def test_snow_level_edges(snow, expected):
    assert snow_level(snow) is expected


def test_levels_order_from_low_to_no_travel():
    assert L < M < H < S < N
    assert [int(x) for x in (L, M, H, S, N)] == [0, 1, 2, 3, 4]


def test_calm_weather_is_low_with_no_causes():
    result = checkpoint_risk(gust_mph=10, rain_in_hr=0, snow_in_hr=0, load_lb=20_000)
    assert result.level is L
    assert result.causes == ()


def test_checkpoint_takes_the_worst_of_wind_rain_snow():
    result = checkpoint_risk(gust_mph=30, rain_in_hr=0.3, snow_in_hr=0.6, load_lb=10_000)
    assert result.level is H
    assert result.causes == ("rain",)


def test_ties_list_every_cause_in_fixed_order():
    result = checkpoint_risk(gust_mph=36, rain_in_hr=0.3, snow_in_hr=1.5, load_lb=10_000)
    assert result.level is H
    assert result.causes == ("wind", "rain", "snow")


# Load rules, applied literally as the brief writes them (choice 5).


@pytest.mark.parametrize("load", [0, 30_000, 30_001, 80_000])
def test_wind_55_is_no_travel_for_any_load(load):
    assert checkpoint_risk(gust_mph=55, rain_in_hr=0, snow_in_hr=0, load_lb=load).level is N


@pytest.mark.parametrize(
    "gust, load, expected",
    [
        (45, 30_000, S),  # at the weight, not over it
        (45, 30_001, N),
        (54.99, 30_000, S),
        (54.99, 30_001, N),
        (44.99, 30_001, H),  # below the wind band: rule does not fire (40,000 rule needs > 40,000)
    ],
)
def test_wind_45_to_54_over_30000_lb_is_no_travel(gust, load, expected):
    assert checkpoint_risk(gust_mph=gust, rain_in_hr=0, snow_in_hr=0, load_lb=load).level is expected


@pytest.mark.parametrize(
    "gust, load, expected",
    [
        (35, 40_000, H),
        (35, 40_001, S),
        (44.99, 40_000, H),
        (44.99, 40_001, S),
        (34.99, 40_001, M),  # below the wind band
    ],
)
def test_wind_35_to_44_over_40000_lb_is_severe(gust, load, expected):
    assert checkpoint_risk(gust_mph=gust, rain_in_hr=0, snow_in_hr=0, load_lb=load).level is expected


def test_load_rule_names_wind_and_load_as_causes():
    result = checkpoint_risk(gust_mph=40, rain_in_hr=0, snow_in_hr=0, load_lb=45_000)
    assert result.level is S
    assert result.causes == ("wind", "load")


def test_load_rule_never_lowers_a_worse_weather_level():
    # Rain is No Travel; the 35-44 mph Severe load rule must not pull it down.
    result = checkpoint_risk(gust_mph=40, rain_in_hr=1.5, snow_in_hr=0, load_lb=45_000)
    assert result.level is N
    assert result.causes == ("rain",)


def test_load_rule_equal_to_weather_level_adds_load_cause():
    # Snow already Severe; the load rule also says Severe.
    result = checkpoint_risk(gust_mph=40, rain_in_hr=0, snow_in_hr=2.5, load_lb=45_000)
    assert result.level is S
    assert result.causes == ("snow", "wind", "load")


@pytest.mark.parametrize("bad", [-0.1, float("nan"), float("inf")])
def test_rejects_impossible_readings(bad):
    with pytest.raises(ValueError):
        wind_level(bad)
    with pytest.raises(ValueError):
        rain_level(bad)
    with pytest.raises(ValueError):
        snow_level(bad)
