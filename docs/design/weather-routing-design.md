# Weather-aware truck routing — design

Status: approach approved by the owner 2026-12-11 (scaled-down Parking App process, MUI + one token file); screens next.
Architecture diagram: `docs/design/architecture.html` (published, owner chose a diagram page 2026-12-11).
Size: full (new screens) — `pipeline.py size`.
Requirements: Spotter brief (local `docs/assessment-brief.md`) + job post (React, **MUI**, DRF, scoring/ranking logic, caching).

## 1. Who uses it and what they need

| User | Goal | What they must see in seconds |
|---|---|---|
| Truck driver / dispatcher | Pick the safest route for this load and departure | Which route is recommended and *why*; where the bad weather is and *when* the truck reaches it |
| Spotter reviewer (grader) | Judge logic, UI smoothness, code | Correct risk levels, smooth map + heatmap, a clear explanation, fast first load |

Design principles: the map is the hero (most of the screen); the answer ("Take Route B — 0 Severe miles, 12 min longer") is
readable without opening anything; colour always comes with a label (risk level words, not only colour); every number has
units (mi, mph, in/hr, local time).

## 2. Screens and states

### S1 — Planner (one page, `/`)

Regions (side-by-side from 900 px wide: left panel 400 px + map; under 900 px, upright iPads included: map on top, bottom sheet with the panel — 3 snap points, peek shows the recommendation banner, the time slider sits just above the sheet) (owner, 2026-12-11: 900 px keeps the map the hero):

1. **Header bar** — app name, light/dark toggle, "How risk is scored" link (opens S3).
2. **Trip form** (panel, top) — Origin, Destination (autocomplete, US only — owner 2026-12-11; picks a place with lat/lon), Departure date + time
   (browser time zone shown). **Place suggestions look like Apple/Google Maps (owner, 2026-12-11):** a list under the
   field, each row = round icon tile (pin for an address or place, buildings for a city) + the name with the typed
   letters in bold + the address or "State, United States" in grey below; up to 5 rows; "No places found in the US"
   when none. Load weight (lb), Checkpoint spacing (10 / 25 / 50 mi segmented control, default 25),
   "Include driver breaks (HOS)" switch, **Plan routes** button.
3. **Recommendation banner** (panel, after a plan) — recommended route name, one-line reason, and the "Leave later?" tip
   when a later start lowers risk ("Leave 4 h later: avoids 38 High-risk miles").
4. **Route cards** (panel) — one per route (1–3): name (via the main highway), distance, drive time, arrival (local),
   miles-per-level bar (Low/Moderate/High/Severe/No Travel), average risk, flags ("No Travel segment"). Selected card
   highlights its route on the map; "Recommended" badge on one.
5. **Checkpoint list** (panel, inside the selected card, collapsible) — each checkpoint: mile, ETA (local), level chip,
   gust / rain / snow values, the reason ("Gusts 47 mph + 42,000 lb → No Travel").
6. **Map** — base map, 3 routes (recommended solid + thick, others thinner), checkpoint dots coloured by level (click →
   popup with the same facts as the list), origin/destination pins, legend.
7. **Heatmap layer + time slider** (map overlay, bottom) — toggle "Weather risk heatmap"; slider 0–48 h after departure
   with play/pause, label "Fri 14:00 (+6 h)"; the truck's position on the SELECTED route at that hour as a marker (interpolated between checkpoint ETAs; pinned at the destination once the hour passes arrival). Trips longer than 48 h: the slider runs to arrival + 2 h, capped at the forecast horizon.
8. **Share** button (after a plan) — copies `/trip/<id>`.

States: **empty** (form + map of the US, hint "Plan a trip to compare routes"); **loading** (button spinner, skeleton
cards, map keeps showing; step messages "Finding truck routes… → Checking the weather… → Scoring risk…" (counts are unknown before the reply)); **error** (inline field errors; banner
for provider trouble with Retry: "Weather service is busy — try again in a minute"); **fewer than 3 routes** ("TomTom
found 2 truck routes for this trip"); **all routes have No Travel** (red banner, least-bad route marked, "Consider a
later departure"); **rate limited** ("Too many plans — wait a minute").

### S2 — Shared trip (`/trip/<id>`)

Same layout as S1, read-only: form shown as a summary line ("Chicago → Denver · Fri 08:00 · 38,000 lb"), a "Planned on
… with the forecast from …" note, "Plan a new trip" button. States: loading, not found (404 page with link home).

### S3 — How risk is scored (dialog)

The brief's threshold table, the load rules, the ranking order, and the interpretation choices — so a reviewer sees the
rules the app uses.

### 2b. How the screens are designed (owner approved 2026-12-11)

**Owner direction (2026-12-11):** goal = answer "which route, and is it safe to leave now?" — safety is WEATHER risk
(forecast wind/rain/snow at the truck's ETA, load weight raises wind risk); traffic only affects drive time.
Priority: (1) the answer with its reason, (2) routes on the map, (3) comparison, (4) when the weather hits
(heatmap + slider), (5) checkpoint detail on demand. Calm by default, more on demand, nothing that shouts at a driver.
Look: polished like Parking App (raised cards, soft shadows, tinted icon tiles, bold/muted type, pill buttons) and
Apple/Google Maps patterns (route bubbles you tap, phone bottom sheet, desktop floating left panel, Layers button).
Route LINES are coloured by weather risk. Each route BUBBLE shows time + a traffic car icon with a word, coloured
green/amber/red ("Light traffic" / "+18 min" / "+45 min heavy"), and tags Safest / Fastest / both. Traffic data from
TomTom (traffic sections + delay); a Traffic view in Layers recolours lines by traffic.
**Picked layout: Option C "Answer first, calm" (owner, 2026-12-11)**, with: desktop Compare opens as a left panel; phone
sheet sizes to its content up to 70% of the screen (map strip with the routes stays visible; map buttons hide while it is
pulled up); map re-fits to the space left. Approved file: `weather-routing-design-assets/approved-index.html`.
**One-glance route summary (owner, 2026-12-11):** each route shows "via <main road>" (TomTom guidance roadNumbers, by
distance), a risk strip (start→finish, coloured by weather), one plain sentence ("Clear to Omaha, severe gusts for 160 mi
past North Platte, then clear"), "Has tolls" (TomTom sectionType=tollRoad — location only, no price), and a road-problems
chip ("1 crash · 3 road works") from sectionType=traffic (simpleCategory + TEC cause codes; cause-code meanings to confirm
at build). Fuller incident text (e.g. lanes closed) only on tap, via TomTom Traffic Incident Details (2,500/month).
GPS "Start" mode is IN (owner, 2026-12-11): your dot on the chosen route, time left, new arrival times from your real
position, and a calm warning when the weather ahead changes ("Strong winds in 40 miles — stop at the next rest area").
No turn-by-turn. Estimate ~1–1.5 h using built-in tools (MapLibre location control, turf maths, Playwright fake location).

Follows the Parking App's process, scaled down to this 16-hour job:

- **One rules file** for screen decisions: `docs/design/SCREEN_RULES.md` (each rule dated, with who decided).
- **One token file**, 3 tiers (primitive → semantic → component), light and dark (`[data-theme="dark"]`):
  `frontend/src/shared/styles/tokens.css` (registered as the design-token source; the token gate blocks new raw values).
  MUI `createTheme` in `frontend/src/app/` reads those CSS variables (`cssVariables`); no raw colour or size anywhere else.
- **Sizes follow one dial** (Parking App §11): drawn at phone 390 and desktop 1280; desktop layout from 900 px (owner, 2026-12-11); text,
  fields and taps never smaller than drawn (taps ≥ 44 px); growth stops at 1.25× on big monitors.
- **Boards:** about 10–12, each screen state drawn for phone and desktop on the project canvas: Planner (empty, loading,
  results, error), route comparison, heatmap + time slider, shared trip, risk-rules dialog, dark mode.
- **Checks on every board:** no cut-off text (facts wrap, never "…"), tap sizes, contrast (light and dark), axe.
- **Skipped (Parking App scale only):** the Python drawing generators and the long look-picking run.
- **Components ported from Parking App to MUI (owner, 2026-12-11):** copy each one's look, behaviour and rules (facts wrap,
  taps ≥ 44 px, search waits ~0.5 s and 3 letters), rebuilt on MUI and themed from the token file. Only what Spotter uses:
  Autocomplete, Segment, ChoiceChips, FactChips, Badge, RowLine, MixBar (miles-per-level bar), Stats, AlertLine, icons.
  They live in `frontend/src/shared/ui/`.
- **Defaults (author's call):** departure = next whole hour; heatmap off until a plan exists; theme follows the system;
  Share shows a "Link copied" toast; the Planner stays on `/`; checkpoint list collapsed and virtualised.
- **Code places (FSD) — one layout for design, plan, diagram and FEATURES.md:** pages `frontend/src/pages/PlannerPage.tsx`, `SharedTripPage.tsx`; widgets
  `frontend/src/widgets/{trip-form,route-compare,route-map,risk-heatmap,drive-panel}/ui/*.tsx`; features `plan-trip, pick-place, share-trip, drive-mode`; entities `trip, route, checkpoint, place`; only `shared/api` (one client: typed results, 30 s timeout, GET-only retry, abort, request id) calls the back end. Layering, error layers (CrashGuard, PageFrame, offline notice) and reusable parts are ported from the Parking App (owner, 2026-12-11); a layer guard test enforces the import rules.

## 3. Main flows

- F1 plan: fill form → Plan → results (banner, cards, map, heatmap available) → select card → inspect checkpoints →
  drag slider / play → share.
- F2 bad input: field errors inline before sending; server errors mapped to the same fields.
- F3 shared link: open → read-only results from the saved snapshot (no new provider calls).

## 4. Architecture

```
Browser (React + TS + MUI + MapLibre GL (OpenFreeMap vector tiles), Vite build, served by Vercel CDN)
   │  same origin  /api/*
   ▼
Django + DRF (Vercel Python function)
   api/        serializers (input shape) · views · one exception handler · AtomicRateThrottle
   services/   trip_planner · heatmap · departure_advisor        (use cases; get adapters/repos passed in)
   domain/     risk · recommend · sampling · hos · geo            (pure, no I/O, unit-tested)
   adapters/   tomtom (routes, search) · openmeteo (hourly, batched) · cache (Redis/local)
   repositories/ trip_repository → Trip model
   │                 │                    │                  │
   ▼                 ▼                    ▼                  ▼
TomTom Routing   Open-Meteo forecast   Upstash Redis       Neon Postgres
+ Search API     (no key, batched)     (cache, throttle)   (saved trips)
```

Dependency rule: domain imports nothing outward; services depend on adapter/repository functions passed in; only
adapters touch the network; only the repository touches the ORM. Keys live only in server env vars.

## 5. API contract

- `GET /api/geocode?q=Chic` → `[{label, lat, lon}]` (≤ 5, cached 1 day, 60/min/IP).
- `GET /api/health` → `200 {status:"ok"}` (no provider call). Every answer carries `X-Request-Id`; the frontend's one client turns each call into `{ok,data}` or `{ok,error}` with the `request_id` (Parking App pattern): `RequestIdMiddleware` sets `X-Request-Id`, the one `exception_handler` copies it into error bodies, and the client (`makeApi`) reads it; `readError` shows its first 8 characters.
- `POST /api/trips` body `{origin:{label,lat,lon}, destination:{…}, departure:"2026-12-12T08:00-06:00",
  load_lb:38000, interval_mi:25, hos:true}` → `201 {id, inputs, routes:[{id, name, distance_mi, drive_s, arrival,
  miles_by_level{…}, avg_risk, flags[], geometry(simplified), checkpoints:[{mile, lat, lon, eta, tz, cell, gust_mph,
  wind_mph, rain_in_hr, snow_in_hr, level, reasons[]}]}], recommended_id, reason, advisor{offset_h, level,
  miles_avoided}|null, checkpoint_hours{start, hours, cells:[[lat,lon]], data:[base64 per cell]}, heatmap{cell_deg, cells:[[lat,lon]], start, hours, frames:[base64]}, notes:[{code,message}],
  planned_at, forecast_at}`. Levels are snake_case (`low`…`no_travel`); heatmap bytes 0–4 = low…no_travel (low drawn
  clear), byte 5 = no forecast (drawn grey-hatched, never as low); geometry `[[lat,lon]]` ~500 points; `reasons[]` are ready-to-show strings; `checkpoint_hours` gives drive mode
  2 bytes per fetched UTC hour per checkpoint cell (level, main cause none/wind/rain/snow), ≤ 0.5 MB, reply ≤ 1 MB. One error envelope
  `{code, message, fields?, retry_after?, request_id}` (request id also in the `X-Request-Id` header): 400 field errors (`HorizonExceeded` on `departure`, `NoRoute` on `destination`), 429 with `retry_after`,
  502/503 typed provider errors (`ProviderTimeout` and `ProviderError` → 502, `ProviderRateLimited` → 503
  with `retry_after` 60; `NoRoute` → 400 on `destination`). 10/min/IP in production.
- `GET /api/rules` → the threshold table and load rules from `domain/risk.py`, so the S3 dialog and the logic share one source.
- Request budget: Vercel `maxDuration` set and one overall deadline in `trip_planner`; the heatmap may move to a second,
  lazy request if the measured reply is too slow or large.
- Weather: one 0.25° grid for snapping, caching and the heatmap; Open-Meteo asked with `timezone=GMT` and UTC
  `start_hour`/`end_hour` = departure … max(arrival + 24 h, departure + 48 h), cut at today (UTC) + 15 days 23:00, so
  every point's hours mean the same instants as the UTC ETAs (display zone per checkpoint from `tzfpy`); the departure
  advisor re-scores from the already-fetched hours (no extra API calls) and drops offsets that reach a no-forecast hour; cache key = (cell size + cell) only — the forecast reply carries no model-run field and the
  default forecast blends models — each entry storing the UTC hours it holds plus `fetched_at`, kept 30 min (a merge
  keeps the earlier `fetched_at`); a hit missing any needed hour fetches only those (two departures sharing a cell —
  test this). Each plan works from the hours it fetched or read in its own request, never re-reading the cache after
  a merge, so a lost concurrent merge costs only a later re-fetch. At most 400 de-duplicated
  locations per plan, in batches of 100. Throttle counts go through Django's cache API.
- Composition root `backend/routing/wiring.py` builds the adapters and hands them to the services.
- `GET /api/trips/<uuid>` → the same body from the saved snapshot; 404 when unknown.

## 6. Data model

`Trip(id uuid pk, origin_label, origin_lat, origin_lon, dest_label, dest_lat, dest_lon, departure_at, load_lb,
interval_mi, hos bool, result jsonb, created_at)` — `result` is a deliberate frozen snapshot (the exact routes,
forecast and answer shown), so a shared link always shows what was decided.
All columns NOT NULL; CHECK `interval_mi IN (10,25,50)` and a load range; index on `created_at`; `forecast_at` stored;
`result` capped (size measured first) and rows older than 30 days deleted. This flat schema is the one the plan uses.

## 7. Risk logic and interpretation choices

As in the build plan draft (`docs/plans/pending/20261211-052516-weather-routing-app-plan.md`, "Interpretation
choices" 1–13): half-open thresholds, gusts for wind, rain + showers, worst-of then load rules, segment miles, ranking
No-Travel → Severe → High → average → time, HOS breaks, departure ≤ now + 12 days (arrival hour must have a forecast), gross weight = load + 35,000 lb tare
for TomTom, time zones.

## 8. Performance (40% of the grade is UI smoothness)

Map and heatmap code split; markers and heatmap drawn on canvas; route geometry simplified on the server (~500 points
per route); heatmap frames sent once and decoded once, so the slider only redraws (no network); provider calls batched
and cached; first-load JS chunk < 500 KB; Vercel CDN for static files.

## 9. Security

Input-shape validation in serializers; route-dependent rules as typed service errors; atomic rate limits; HSTS, nosniff,
frame-ancestors none, CSP (`default-src 'self'`, `script-src 'self'`, `style-src 'self' 'unsafe-inline'` for MUI/Emotion,
`connect-src`/`img-src` + `worker-src blob:` for tiles.openfreemap.org); DEBUG off; keys only in env; no accounts by design; trip ids are
unguessable UUIDs; outbound hosts fixed.

## 10. Open questions for the owner

1. Look: accent colour and corner shape (asked at the look step). UI library decided: MUI (owner, 2026-12-11).
2. Layout option (5 options next, side by side).
3. Shared trip opened after its departure: **decided (owner, 2026-12-11)** — show the saved result with
   "Forecast is from {date}; plan again for current weather", no new provider calls.

## 11. Check first (unverified claims from the gap-hunt — each a task before the build depends on it)

Open-Meteo budget (one uncached plan ≤ 400 locations + one retried batch of 100 = 500 vs 600/min; 10,000/day ≈ 25 cold plans; one retried batch per plan, so about one cold plan a minute; per-location counting not yet measured on our key);
request budget: `maxDuration` 30 s in vercel.json, one 25 s `trip_planner` deadline, each provider call min(8 s, time left); Vercel Python bundle size, duration,
4.5 MB reply cap and cold start; a real 3-route reply and saved-row size; MUI + map first-load chunk < 500 KB; MUI
theme from tokens.css in light and dark; TomTom request counting and 3 routes on short/long trips; Neon wake time and
Upstash command budget; OpenFreeMap tile terms; HOS model (30-min + 10-h breaks only) stated in the README.
