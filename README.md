# Spotter — weather-aware truck routing

Enter where a truck starts and ends, when it leaves and how heavy the load is. The app finds 3 truck routes, checks
the weather at each point along every route **at the hour the truck will actually be there**, scores the risk with the
brief's rules, recommends the safest route and shows everything on a map, with a weather heatmap you can move through
the next 48 hours.

**Live app:** https://spotter-weather-routing-six.vercel.app · **Architecture page (diagrams):** [`docs/architecture/index.html`](docs/architecture/index.html)

## What it does

- **3 truck routes** from TomTom's truck mode (the truck's gross weight, departure time, traffic), each named by its
  main road ("via I-80"), with tolls and live road problems.
- **Weather at the truck's ETA**, sampled every 10, 25 or 50 miles (you pick; 25 by default), from Open-Meteo's hourly
  forecast: wind gusts, rain and snow.
- **Risk per checkpoint** (Low, Moderate, High, Severe, No Travel) from the brief's wind / rain / snow thresholds and
  load rules, then a **recommended route**: fewest No-Travel miles, then Severe, then High, then average risk, then time.
- **Map** with the three routes, their checkpoints and a side-by-side compare view.
- **Weather over time:** a heatmap of the whole corridor, hour by hour for 0–48 h after departure, with a slider, a
  play button and a truck marker moving along the recommended route.

Extras, each there for a reason:

- **"Leave later?"** — if leaving a few hours later lowers the risk, the app says so: "Leave 3 h later (…): avoids 120
  High-or-worse miles."
- **Hours of service** (optional) — inserts the mandatory breaks (30 min after 8 h driving, 10 h off after 11 h) so the
  ETAs, and so the weather hours, are realistic on long trips.
- **Share link** — the trip's inputs live in the URL; opening it plans the trip again with the current forecast.
- **Drive mode** — uses the phone's location: a dot on the route, miles left, a new arrival time, and one calm alert
  for the weather ahead at the hour you will actually reach it (re-timed when you run late or early).
- **Phone and computer layouts, light and dark mode, an offline notice.**

## Run it locally

Needs Python 3.12+ with [uv](https://docs.astral.sh/uv/), and Node 22 or newer.

```bash
cd backend
cp .env.example .env    # then put your TomTom key in TOMTOM_API_KEY (free key at developer.tomtom.com)
uv sync
uv run --env-file .env python -m django runserver 127.0.0.1:8000
```

```bash
cd frontend
npm ci
npm run dev             # http://127.0.0.1:5173 — /api goes to the Django server on :8000
```

No TomTom key? Set `PROVIDER_MODE=fixture` in `backend/.env` and the backend serves recorded TomTom and Open-Meteo
answers (Chicago → Denver), so the app plans with no key and no provider calls (map tiles still come from
OpenFreeMap).

| Setting | What it does |
|---|---|
| `TOMTOM_API_KEY` | Routing, place search and road problems (required in live mode) |
| `DJANGO_SECRET_KEY` | Required whenever `DJANGO_DEBUG` is off |
| `REDIS_URL` | Upstash Redis for the cache and rate limits; without it, memory is used |
| `PROVIDER_MODE` | `live` (default) or `fixture` (recorded answers, no network) |
| `THROTTLE_PLAN`, `THROTTLE_GEOCODE` | Per-client limits, default `10/min` and `60/min` |

## How it is built

React + TypeScript (Vite, MUI, MapLibre GL on OpenFreeMap tiles) in front of a Django REST API, both on Vercel at one
address, so there is no cross-site setup. The full picture, with diagrams, is on the
[architecture page](docs/architecture/index.html); the rules for where code goes are in [ARCHITECTURE.md](ARCHITECTURE.md).

```
backend/routing/
  domain/     pure rules, no network: risk, recommend, sampling, hours of service, geometry
  adapters/   TomTom, Open-Meteo, cache (Redis or memory), time zones, recorded fixtures
  services/   trip planner, heatmap, departure advisor — join adapters and rules
  api/        input checks, one error handler, request ids, throttles, views
frontend/src/  (Feature-Sliced Design: imports only point down)
  app/ → pages/ → widgets/ → features/ → entities/ → shared/
```

The backend stores nothing: no database, no accounts. Redis only holds cached answers and rate-limit counts.

## Choices I made where the brief was open

1. "10 / 25 / 50 miles" is a sampling interval you choose; 25 is the default.
2. The brief's ranges share their end points (25–35, 35–45 mph…). Each value belongs to exactly one level, lower bound
   included: wind 25–<35 mph Moderate, 35–<45 High, 45–<55 Severe, 55+ No Travel; rain 0.10–<0.25 in/h Moderate,
   0.25–<0.50 High, 0.50–1.00 Severe, over 1.00 No Travel; snow 0.5–<1.0 in/h Moderate, 1.0–<2.0 High, 2.0–3.0
   Severe, over 3.0 No Travel. Every edge is tested.
3. Wind uses **gusts**, which are what tip high-sided trailers; sustained wind is shown beside them.
4. A checkpoint's level is the worst of wind, rain and snow; the load rules can raise it, never lower it.
5. The load rules are applied exactly as the brief writes them, even though heavier loads are usually more stable in
   wind.
6. Each checkpoint covers the miles of its own stretch (half the gap to each neighbour), so "Severe miles" are real
   miles.
7. No Travel ranks worse than Severe. A route with any No-Travel mile is "not recommended"; if all three have one, the
   least-bad is shown with a warning.
8. The ETA at a checkpoint comes from TomTom's own timing along the route, not a straight distance ratio; with hours of
   service on, the breaks are added.
9. Forecast hours are rounded to the nearest hour. Departure can be at most 12 days ahead, so the 48-hour heatmap
   always fits inside Open-Meteo's forecast. An hour with no forecast is shown as "no forecast", never as safe.
10. Rain = Open-Meteo's `rain` + `showers` (`rain` alone leaves out showers).
11. Times: you enter the departure in your own time zone; everything is computed in UTC and each checkpoint is shown in
    its local time.
12. The load rules use the cargo weight you enter; TomTom gets the gross weight (load + 35,000 lb for a typical tractor
    and 53 ft trailer).
13. A departure in the past is sent to TomTom as "now"; a share link whose departure has passed plans from now and says
    so.

## Security

- **Keys stay on the server.** The browser only talks to `/api`; TomTom is called by Django with a key from the
  environment. No key is in the repo or the built frontend.
- **Every input is checked on the server** (coordinates, load 1,000–80,000 lb, interval, departure window), whatever
  the form allows. Errors come back as plain messages with a request id, never a stack trace.
- **Rate limits per client:** 10 plans and 60 place searches a minute, counted atomically in Redis; road-problem
  lookups also stop at 80 a day, to stay inside TomTom's free tier. Over a limit the app says so in plain words.
- **Headers:** a strict Content-Security-Policy (scripts only from the app itself; map tiles only from OpenFreeMap),
  HSTS, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin`, and a Permissions-Policy that allows
  location for this site only.
- **Little to steal:** no database, no accounts, no cookies, nothing saved. Drive mode reads your location in the
  browser; it reaches the server only when you press "Plan again" while driving, as that plan's starting point, and is
  not stored.

## Speed

- Pages, the map and the map library load only when needed; the map draws with WebGL, and animations move only
  transform and opacity.
- One Open-Meteo request covers many points; weather is cached for 30 minutes and only missing hours are fetched.
- The heatmap ships as compact byte strings (one per hour), not JSON objects.
- Measured with the CPU slowed 4×: dragging the time slider and a 60-second drive kept slow frames (over 33 ms) under
  0.2 %.

## Tests

| What | Count | Run |
|---|---|---|
| Backend: risk edges, ranking, sampling, hours of service, heatmap, adapters, API, throttles | 202 | `cd backend && uv run pytest` |
| Frontend unit and component tests, plus a layer-boundary guard | 142 | `cd frontend && npx vitest run` |
| End-to-end in Chromium: plan, compare, heatmap, errors, offline, share, drive mode, smoothness; phone and computer, light and dark | 47 | `cd frontend && npm run e2e` |
| The same end-to-end tests in Safari's engine (WebKit) | 43 | `cd frontend && npm run e2e:safari` |

The end-to-end tests run against the real Django API in fixture mode, and fail on any console error or failed request
they did not expect.

## Limits

- The heatmap covers 0–48 h from departure only; departures can be at most 12 days ahead.
- Weather comes from Open-Meteo's free tier: roughly **one new (uncached) plan a minute, about 12 an hour and 25 a
  day** before it starts refusing. Plans for the same area within 30 minutes reuse the cache and cost nothing.
- Road-problem lookups stop at 80 a day (TomTom's free monthly allowance spread over the month); past that the app says
  so.
- **No database:** a share link holds the trip's inputs, not its result. Each open plans again with the current
  forecast, so it counts against the same limits (free within the 30-minute cache).
- Lighthouse on the live site: 96 on desktop, 48 on its simulated slow phone, where the map library's start-up
  (about 2.8 s of script time) dominates. Loading the map after the form is usable is the next speed step.
- Routes are as good as TomTom's truck data; the app does not check bridge heights or hazmat rules.

## Time spent

About 16 hours: 15.95 h of measured active time on 11 December 2026. Breaks of more than 20 minutes are left out, and
every active window and break is listed in [TIMELOG.md](TIMELOG.md#work-hours-log-active-windows-and-the-breaks-taken-out).
Built with Claude Code as my coding assistant.
