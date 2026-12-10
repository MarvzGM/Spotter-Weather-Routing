# Tooling choice — map, traffic, sheet, geo (research 2026-12-11, one web-research read; not yet owner-approved)

| Need | Pick | Replaces | Why | Free limit / source |
|---|---|---|---|---|
| Map renderer | maplibre-gl 6.22 (BSD-3) + react-map-gl 8.1 (`react-map-gl/maplibre`) | react-leaflet (plan), TomTom SDK, Google Maps JS | WebGL, native heatmap layer, per-segment data-driven line colours; ~300 KB gz vs Leaflet ~42 KB; react-leaflet 5 is Hippocratic-2.1, not MIT | free (npm, unpkg) |
| Basemap light/dark | OpenFreeMap positron / dark | CARTO raster (plan) | no key, no limits, Apple-Maps-like grey look; OSM attribution | https://openfreemap.org/tos/ (no SLA) |
| Fallback basemap | TomTom Orbis style | — | same key, MapLibre style | 200K tiles / month |
| Traffic layer | TomTom Traffic Flow vector tiles | — | plugs into MapLibre | 200K tiles / month |
| Route traffic data | TomTom Calculate Route `sectionType=traffic`, `computeTravelTimeFor=all` | — | per-section JAM / delay / magnitude; `trafficDelayInSeconds` | 20K routes / month |
| Bottom sheet | react-modal-sheet 5.7 (MIT, peer `motion`) | MUI SwipeableDrawer (no snap points), vaul (unmaintained) | real snap points, MUI renders inside | npm |
| FE geo | @turf/nearest-point-on-line, @turf/along, @turf/line-slice-along (7.5) | @turf/turf (whole) | GPS snapping, truck marker, next risky stretch | npm |
| BE geo | `simplification` 2.0 + plain haversine | rdp, shapely, timezonefinder | small function | PyPI |
| Weather HTTP | httpx 0.29 + Upstash Redis cache | requests, openmeteo-requests + requests-cache | one cache, one client | PyPI |

Skipped: TomTom Maps SDK for JS (proprietary licence, pulls all of turf + lodash + zod); Google Maps JS (billing account, closed basemap).

## Limits and risks
- TomTom quotas are MONTHLY (20K routes, 200K tiles): cache routes, traffic layer off by default. Unverified: whether alternatives count as one request.
- Open-Meteo free tier is non-commercial: 600/min, 5K/h, 10K/day; >10 variables or >2 weeks counts extra; per-location counting unverified. State non-commercial use in the README.
- Vercel Python: 4.5 MB response cap (heatmap frames must be compact: int8 per cell × 49 h), Hobby 300 s, Python 3.12+; Django 6.1 + DRF 3.18 + psycopg 3.3 fit.
- MapLibre heatmap is density-based: drive `heatmap-weight` by risk, or use a cell grid so colour means risk.
- Tile URLs expose the TomTom key in the browser: separate key, restrict by domain if TomTom supports it (unverified).

## Examples to learn from
- fxi/trailcast (MIT): MapLibre + Open-Meteo weather along a GPX track — https://github.com/fxi/trailcast
- open-meteo/weather-map-layer (GPL-2.0: read, never copy) — https://github.com/open-meteo/weather-map-layer

## Clashes found in what we already have
- Parking App ports: Autocomplete, Segment, Badge, ChoiceChips duplicate MUI parts → style MUI's own; port only MixBar, FactChips, RowLine, Stats, AlertLine.
- Icons: MUI icons vs Parking App drawn icons — pick one.
- Rate limit: DRF throttle vs Upstash — pick one (Redis-backed DRF throttle via Django cache).
- Playwright at repo root, vitest in frontend/ — e2e uses the root copy only.
- Guards against redundancy: knip (unused/duplicate deps) and jscpd (copy-paste) from shared tools.

## Second pass — whole package or idea only, and open GitHub issues (2026-12-11)

| Tool | Verdict | Issues we'd hit → workaround |
|---|---|---|
| maplibre-gl | Install, ≥ 6.21 (6.20 GPS events had no position: #9178/#9200, fixed 6.21) | #8698 GeolocateControl watch counter breaks after denial/remount → own `useGeoWatch` hook + own dot. #9163 style diff switch throws → `setStyle(diff:false)`, re-add layers on `style.load`. #5037/#8096 line-gradient not data-driven → split routes into risk segments, data-driven `line-color`. |
| react-map-gl 8.1 | Install (markers as React portals, layer lifecycle, line clicks) | #1998 control trigger on mount → call in `onLoad`. #2591 default maxBounds crash → set explicitly or never. #2410 React 19 warning only. |
| @turf/* | Idea only — write `routeGeometry.ts` (~40 lines, cumulative distances) | turf #3023, #3055, #1577 are the edge cases our unit tests must cover (end of line, off-line point, zero-length slice). |
| react-modal-sheet | Replace — write `BottomSheet.tsx` (~70 lines, MUI Paper + pointer events, 3 snaps, drag on handle only) | #185 StrictMode, #221 scroll after snap, #223/#243 iOS, #239 Firefox drag. MUI SwipeableDrawer has no snaps. |
| Playwright | Install (already) | Fake drive: `permissions:['geolocation']` + `setGeolocation` loop (whether it fires an existing watch is unverified — first spec checks it). Expose `window.__map` in test builds; wait for `idle`; click lines at `map.project()`. |

Unverified: iOS Safari GPS behaviour (needs a real phone over HTTPS); watchPosition battery cost.
