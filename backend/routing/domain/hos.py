"""FMCSA hours-of-service breaks for the ETA — pure (README choice 8).

A shift is at most 11 h of driving followed by 10 h off; inside a shift, driving past 8 h takes a
30-min break first. The 10 h off also restarts the 8 h clock. A break is added only once driving
goes on past a limit, so a stop reached at exactly 8 h (or 11 h) carries no break for that limit."""

from __future__ import annotations

import math

SHIFT_DRIVE_S = 11 * 3600
SHORT_BREAK_AFTER_S = 8 * 3600
SHORT_BREAK_S = 30 * 60
LONG_BREAK_S = 10 * 3600


def elapsed_with_breaks(drive_s: float) -> float:
    """Clock time from departure to the point reached after `drive_s` seconds of driving."""
    if drive_s < 0:
        raise ValueError("driving time cannot be negative")
    if drive_s == 0:
        return 0.0
    full_shifts = math.ceil(drive_s / SHIFT_DRIVE_S) - 1  # shifts finished before this point
    in_shift = drive_s - full_shifts * SHIFT_DRIVE_S
    short_breaks = full_shifts + (1 if in_shift > SHORT_BREAK_AFTER_S else 0)
    return drive_s + full_shifts * LONG_BREAK_S + short_breaks * SHORT_BREAK_S
