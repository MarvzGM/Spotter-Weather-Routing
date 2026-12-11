# Loom walkthrough — outline (about 8 minutes)

Talk to a non-developer first, then show the code for the reviewer. Keep the app open on the live link, the
architecture page in a second tab, and the repo in the editor.

## 1. The problem and the answer (0:00–1:00)
- "A dispatcher picks a route by time. A truck driver also needs to know what the weather will be **where the truck
  will be, when it gets there** — not the weather now."
- One sentence on the result: 3 truck routes, weather at each checkpoint's ETA, a risk level per checkpoint, a
  recommended route, a heatmap over 48 hours.

## 2. Demo: plan a trip (1:00–3:30)
- Chicago → Denver, leave tomorrow 06:00, 38,000 lb, every 25 miles. Press Plan.
- The answer card: recommended route and why (fewest Severe / High miles), "Leave N h later" when it helps.
- Compare routes: three cards side by side; open one route's checkpoints (time, wind gust, rain, snow, level).
- Weather over time: drag the slider, press play — the truck marker moves while the heat cells change hour by hour.
- Share: copy the link, open it in a new tab — it plans again with the current forecast.
- Phone width + dark mode; turn the network off to show the offline notice.

## 3. Demo: drive mode (3:30–4:30)
- On a phone (or the browser's location set to the route start): Start → dot on the route, miles left, new arrival,
  one weather-ahead alert. Explain the re-timing: an hour late, the alert reads the next hour's weather.

## 4. How the risk is decided (4:30–5:30)
- Open "How risk is scored" (the brief's table served by the API).
- The open choices from the README: gusts not sustained wind, one level per boundary value, worst of the three then
  load rules, No Travel ranked above Severe, miles per checkpoint stretch.

## 5. How it is built (5:30–7:15) — architecture page, then one folder per idea
- Section 1 "The big picture", then 4 "One 'Plan trip', step by step": browser → `/api/trips` → planner service →
  TomTom + Open-Meteo adapters → pure rules; section 5 shows what the cache keeps.
- Backend (section 3): `backend/routing/domain/` (pure rules, `risk.py`, `recommend.py` — tested at every edge), `adapters/`
  (the only code that talks to the network; fixture mode), `services/trip_planner.py` (joins them), `api/` (input
  checks, one error handler, throttles).
- Frontend (section 2): Feature-Sliced Design — `pages → widgets → features → entities → shared`, imports only point down,
  checked by a test.
- Security in one breath: keys only on the server, every input checked server-side, per-client limits in Redis,
  strict CSP and headers, nothing stored.

## 6. Proof and limits (7:15–8:00)
- Tests: 202 backend, 142 frontend, end-to-end in Chromium and Safari's engine, phone and computer, light and dark,
  with a console check that fails on any unexpected error.
- Limits, said plainly: 48-hour heatmap, free weather budget (about one uncached plan a minute), no database — a share
  link re-plans.
- Close: "About 14 hours, logged in TIMELOG.md, built with Claude Code as my coding assistant."
