"""FMCSA hours-of-service breaks inserted into the ETA (README choice 8): a 30-min break once 8 h
of driving have passed, and 10 h off once 11 h have passed; the 10 h off also resets the 8 h clock.
A break is added only when driving goes on past the limit (arriving at exactly 8 h needs none)."""

import pytest

from routing.domain.hos import elapsed_with_breaks

H = 3600


@pytest.mark.parametrize(
    "drive_h, elapsed_h",
    [
        (0, 0),
        (7.5, 7.5),
        (8, 8),  # exactly at the limit: no break yet
        (8.01, 8.51),  # past it: +30 min
        (11, 11.5),  # end of the first shift: one 30-min break so far
        (11.01, 21.51),  # past 11 h: +10 h off
        (19, 29.5),  # second shift at exactly 8 h: no second short break yet
        (19.5, 30.5),  # second shift past 8 h: second 30-min break
        (22, 33),  # two full shifts: 2 short breaks, 1 long one
        (22.5, 43.5),  # third shift starts after a second 10 h off
    ],
)
def test_breaks_are_inserted_at_the_limits(drive_h, elapsed_h):
    assert elapsed_with_breaks(drive_h * H) == pytest.approx(elapsed_h * H)


def test_elapsed_never_decreases_as_driving_grows():
    times = [elapsed_with_breaks(s) for s in range(0, 60 * H, 300)]
    assert times == sorted(times)


def test_rejects_negative_driving_time():
    with pytest.raises(ValueError):
        elapsed_with_breaks(-1)
