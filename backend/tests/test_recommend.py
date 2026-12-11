"""Route totals and the recommendation (README choices 6 and 7): each checkpoint covers half the gap
to each neighbour; ranking key = (No-Travel miles, Severe miles, High miles, mile-weighted average
risk 0–4, travel time); a route with any No-Travel mile is flagged not recommended."""

import pytest

from routing.domain.recommend import Candidate, recommend, route_risk, segment_miles
from routing.domain.risk import Level

L, M, H, S, N = Level.LOW, Level.MODERATE, Level.HIGH, Level.SEVERE, Level.NO_TRAVEL


# --- segment miles ---------------------------------------------------------------------------


def test_segment_miles_split_each_gap_in_half():
    assert segment_miles([0, 25, 50, 60]) == [12.5, 25.0, 17.5, 5.0]


def test_segment_miles_sum_to_the_route_length():
    positions = [0, 25, 50, 75, 100, 112.4]
    assert sum(segment_miles(positions)) == pytest.approx(112.4)


def test_single_checkpoint_covers_no_miles():
    assert segment_miles([0]) == [0.0]


def test_segment_miles_reject_out_of_order_positions():
    with pytest.raises(ValueError):
        segment_miles([0, 30, 20])


# --- route totals ----------------------------------------------------------------------------


def test_route_risk_counts_miles_per_level():
    risk = route_risk([0, 25, 50, 75, 100], [L, M, H, S, L])
    assert risk.miles_by_level == {L: 25.0, M: 25.0, H: 25.0, S: 25.0, N: 0.0}


def test_route_risk_average_is_mile_weighted():
    # 50 mi Low (0) + 50 mi Severe (3) → 1.5
    risk = route_risk([0, 50, 100], [L, S, S])
    assert risk.miles_by_level[S] == 75.0
    assert risk.avg_risk == pytest.approx((25 * 0 + 75 * 3) / 100)


def test_route_with_a_no_travel_mile_is_flagged():
    assert route_risk([0, 25, 50], [L, N, L]).flags == ("no_travel",)
    assert route_risk([0, 25, 50], [L, S, L]).flags == ()


def test_route_risk_needs_one_level_per_checkpoint():
    with pytest.raises(ValueError):
        route_risk([0, 25, 50], [L, L])


# --- recommendation --------------------------------------------------------------------------


def cand(cid, *, nt=0.0, severe=0.0, high=0.0, avg=0.0, drive_s=3600):
    from routing.domain.recommend import RouteRisk

    miles = {L: 0.0, M: 0.0, H: high, S: severe, N: nt}
    return Candidate(cid, RouteRisk(miles, avg, ("no_travel",) if nt > 0 else ()), drive_s)


def test_fewer_no_travel_miles_wins_over_everything_else():
    r = recommend([cand("a", nt=5, drive_s=100), cand("b", nt=0, severe=300, high=300, avg=3, drive_s=9000)])
    assert r.recommended_id == "b"
    assert r.reason == "fewer_no_travel_miles"
    assert r.all_no_travel is False


def test_tie_on_no_travel_then_fewer_severe_miles_wins():
    r = recommend([cand("a", severe=20, drive_s=100), cand("b", severe=10, high=200, avg=2, drive_s=900)])
    assert (r.recommended_id, r.reason) == ("b", "fewer_severe_miles")


def test_tie_on_severe_then_fewer_high_miles_wins():
    r = recommend([cand("a", severe=10, high=30, drive_s=100), cand("b", severe=10, high=20, avg=2, drive_s=900)])
    assert (r.recommended_id, r.reason) == ("b", "fewer_high_miles")


def test_tie_on_high_then_lower_average_risk_wins():
    r = recommend([cand("a", high=20, avg=1.2, drive_s=100), cand("b", high=20, avg=0.9, drive_s=900)])
    assert (r.recommended_id, r.reason) == ("b", "lower_average_risk")


def test_tie_on_average_then_shorter_travel_time_wins():
    r = recommend([cand("a", avg=0.5, drive_s=7200), cand("b", avg=0.5, drive_s=7100)])
    assert (r.recommended_id, r.reason) == ("b", "shorter_travel_time")


def test_full_tie_keeps_the_first_route():
    r = recommend([cand("a", avg=0.5, drive_s=7200), cand("b", avg=0.5, drive_s=7200)])
    assert (r.recommended_id, r.reason) == ("a", "tie")


def test_float_noise_does_not_break_a_tie():
    # 0.1 + 0.2 != 0.3 in floats; equal miles must still tie and fall through to travel time.
    r = recommend([cand("a", severe=0.1 + 0.2, drive_s=200), cand("b", severe=0.3, drive_s=100)])
    assert (r.recommended_id, r.reason) == ("b", "shorter_travel_time")


def test_single_route_is_recommended_as_the_only_option():
    r = recommend([cand("a", avg=2)])
    assert (r.recommended_id, r.reason) == ("a", "only_route")


def test_when_every_route_has_no_travel_the_least_bad_is_shown_with_a_warning():
    r = recommend([cand("a", nt=12), cand("b", nt=4), cand("c", nt=9)])
    assert r.recommended_id == "b"
    assert r.all_no_travel is True


def test_recommend_needs_at_least_one_route():
    with pytest.raises(ValueError):
        recommend([])
