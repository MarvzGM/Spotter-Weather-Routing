# Builder-check — weather-routing design (2026-12-11, one Explore read)

## Answered already
Risk levels/ranking/all-No-Travel; fewer than 3 routes; time zones (UTC stored, local shown); CARTO tiles + canvas; slider
offline + reduced motion; shared trip makes no provider calls, 404 when unknown; token file + tiers + light/dark.

## Minor — author's call (picked)
1. Heatmap payload needs `cell_deg`; bytes 0–4 = Low…No Travel, Low drawn transparent.
2. Add `planned_at` + `forecast_at` to the trip body (S2 note).
3. Advisor gain → `{offset_h, level, miles_avoided}`.
4. Enums: snake_case levels (`no_travel`), `notes:[{code,message}]`, ready-to-show `reasons[]`.
5. One error envelope `{code, message, fields?, retry_after?}`; HorizonExceeded on `departure`.
6. Loading text is generic steps (counts unknown before the response).
7. Truck marker follows the SELECTED route, interpolated between checkpoint ETAs, pinned at destination after arrival.
8. Geometry `[[lat,lon]]`, ~500 points.
9. Phone sheet: 3 snap points, peek shows the banner; slider sits above the sheet.
10. Defaults: departure = next whole hour; heatmap off until a plan; theme follows system; "copied" toast; stays on `/`.
11. Checkpoint list collapsed by default, virtualised.
12. S3 rules content: served by the back end (one source — see architecture-check 6).
13. Folder layout: the design's widgets win; plan + FEATURES updated.
14. Growth cap via CSS `clamp()`.

## Owner's decisions
1. Desktop layout from 600 px leaves a 200 px map → recommended 900 px.
2. Layout still open until the option pick.
3. Accent/shape (answered: #1d4ed8, Soft) and 5 risk colours, colour-blind-safe, both themes.
4. US-only place search (recommended).
5. Shared trip after its departure: note "Forecast is from {date}; plan again" (recommended).
