# Architecture-check — weather-routing design (2026-12-11, audit-change nine questions, design mode)

Verdict: NEEDS WORK (no blocker; all fixes are design text).

| Q | Verdict | Finding |
|---|---|---|
| Q1 | concern | `trip_planner` does everything in one synchronous POST; ~7 Open-Meteo batches with retries; no function time limit stated. |
| Q2 | concern | Trip model differs design vs plan; no CHECK/NOT NULL; no size cap/retention for `result`; no forecast time stored. |
| Q3 | concern | No composition root named; throttle touches Redis outside adapters; FSD placement differs across design/plan/diagram/FEATURES. |
| Q4 | concern | Threshold table twice (domain + S3 dialog); three grid sizes. |
| Q5 | concern | Weather cache key (cell, run hour) ignores the hour window → a second departure can get missing hours (correctness bug). |
| Q6 | concern | stack.json says express/e2e off; FEATURES template entry; spec path mismatch. |
| Q7 | concern | 600 px breakpoint → 200 px map; trips > 48 h outrun the slider; S2 needs a stored forecast time. |
| Q8 | concern | Cache key interaction (above); retries can exceed the time limit → timeout not typed 502; throttle bypass tests missing (rotating XFF, cache outage). |
| Q9 | concern | Look/layout open; §7 defers rules to the plan. |

## Changes the design takes
1. Weather cache key includes the hour window, or cache whole-day series per cell; test two departures sharing a cell.
2. One FSD layout across design, plan, diagram, FEATURES.
3. Composition root `routing/wiring.py`; throttle via Django cache API.
4. One Trip schema with constraints, size cap/retention, `forecast_at`.
5. maxDuration + overall deadline; timeout → typed 502; heatmap may be a second lazy request.
6. `GET /api/rules` so S3 and the domain share one source.
7. Raise the desktop breakpoint; slider rule for trips > 48 h.
8. Throttle bypass tests (rotating XFF, spoofed header, cache outage).
9. Fix stack.json, FEATURES template entry, ARCHITECTURE.md, CHECKLIST backend scopes.
10. Diagram wording: security lives in api/ + services + Vercel headers.
