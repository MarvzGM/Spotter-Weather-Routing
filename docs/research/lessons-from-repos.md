# Lessons from other projects — ideas, process, mistakes (2026-12-11; no code copied)

## 1. Bottom sheet (react-modal-sheet, vaul)
Ideas: predict landing = position + velocity × 0.2 s; tiny moves (< ~20 px) return to nearest snap; velocity > 0.4 px/ms
moves one snap that way, else nearest; drag stays a drag until release (pointer capture); handle-only drag; no overshoot.
Mistakes: body drag fights content scroll (modal-sheet #128/#122, vaul #358); Firefox Android drag (#239); stale scroll after
snap (#221); iOS focus while scrolling (#223); scroll lock blocks the page behind (#139/#124); vaul non-modal still blocks
map clicks (#534/#432) and traps focus (#497); drag during animation (#126); unmount mid-drag null ref (#188); vh heights
with Safari's bar (#155); StrictMode + motion (#185); Reduce Motion (#235).
Our rule: pointer events on the handle only + setPointerCapture; MUI list is plain overflow:auto; translateY with px snaps
from the measured container (no vh); vaul-style velocity; no backdrop, no body styles, no scroll lock (map keeps panning);
new drag cancels animation; clamp to snaps; prefers-reduced-motion; clean up listeners; test under StrictMode.

## 2. Route geometry (turf along / line-slice-along / nearest-point-on-line)
Mistakes: mixed great-circle vs planar maths (#3055, #2390/#2402/#1362, #2023/#2234); index past end at last vertex
(#3023/#3008); duplicate vertices (#2906/#2807); zero-length slice throws (#1577); duplicate coords in slices (#2946);
negative distances (#2567/#2148); far points snap to wrong end (#2870).
Our rule: one model — cum[] metres (haversine) per route; snap per segment in a local equirectangular plane, clamp t;
distance = cum[i] + t·len; linear lng/lat interpolation; binary search on cum; slice = start + inner vertices + end; live GPS
searches ±50 segments around the last index, full search fallback; dedupe vertices; clamp to [0,total]; assert |Δlng|<180.
Tests: vertex, mid-segment, before start / after end, last vertex index ≤ n−2, duplicates, 0 and total, out-of-range
clamps, slice (d,d) no throw, start>end, round trip ≤ 1 m, zigzag picks closest, point 1° away.

## 3. GPS hook (MapLibre geolocate_control)
Ideas: states OFF → WAITING → ACTIVE_LOCK ⇄ BACKGROUND (+ errors); user pan drops follow (resize/zoom don't, #3504);
keep last fix to recentre at once; accuracy circle in metres; stale dot on error.
Mistakes: module-level watch counter leaks (#8698); spread of GeolocationPosition loses prototype fields (#9178/#9200);
fast removal throws (#2387); double button on remount (#4268); unhandled background error (#2294); jumping bubble (#2449);
no public state (#8881).
Our rule: states idle | requesting | tracking(follow|free) | denied | unavailable | error(stale); one watch per hook,
clearWatch on unmount; copy coords fields explicitly; code 1 → denied + stop; 2/3 → keep watch, mark stale;
permissions.query only as a hint (Safari); user movestart (originalEvent) → follow off; hidden tab → pause, visible → one
fresh fix; mounted guard on callbacks; accuracy circle as GeoJSON metres.

## 4. Weather along a route (fxi/trailcast, MIT)
Their pitfalls: samples only the first 8 middle points (skews to the start); daily data, no ETA→hour; one request per
point; cache never evicted; 11 m cache key rarely hits.
Our rule: sample by distance + start/end; ETA per sample from cumulative drive time, rounded to the hour UTC; one batched
Open-Meteo call (comma lists, hourly window); cache key 0.1° + hour with TTL and eviction; past horizon → "no forecast".

## 5. Coloured routes + bubbles (valhalla/web-app, graphhopper-maps)
Ideas: one source, three layers — white casing, colour line from feature properties, invisible wide hit line
(interactiveLayerIds); unselected routes dimmer and lower; click selects.
Gap: neither places fixed bubbles on lines (hover popups only — weak on phones).
Our rule: one feature per risk stretch, data-driven line-color; selected route drawn last; wide transparent hit layer;
bubble at the midpoint of the stretch farthest from the other routes, symbol with variable anchor, sort key (selected
first), no overlap; tap bubble selects the route.

## 6. Chrome AND Safari — what made Parking App work on both (owner's own project)
Source: Parking App `tests/guards/iphoneTraps.ts` + `iphone-traps.test.ts`, `docs/design-system-map.md` §9,
PARKING_RULES §14 (2026-12-04, 2026-12-08), `docs/base-parts.md`.
1. **No layout from the window height** — no `innerHeight`, no `vh` (Safari's bottom bar slides ~80 px); use `dvh` or
   the last measured layout. (Our sheet already measures its container — same rule.)
2. **No CSS `zoom`** — Safari divides measured positions by it; scale with rem × a dial instead.
3. **No page-size SVG/CSS masks** — Safari re-draws while scrolling (200–400 ms stalls).
4. **Notch and home bar** — `viewport-fit=cover` + `env(safe-area-inset-*)` as --safe-top / --safe-bottom on every bar,
   sheet and pinned element (our bottom sheet and GPS bar need it).
5. **Field text ≥ 16 px on iPhone** — otherwise Safari zooms in when a field is tapped (origin/destination fields).
6. **Pull to refresh / sheet swipe built in-app** — Android gives some gestures free, iPhone does not.
7. **How it was proven:** a code guard test (vitest) that fails on each trap, with "cheats" it must also catch; every
   piece run in Playwright **WebKit** as well as Chrome; touch, location and keyboard pieces spot-checked on the **iPhone
   simulator**, because WebKit on a Mac is not an iPhone. Desktop WebKit cannot fake touch — swipe tests run in Chrome,
   the iPhone swipe on the simulator.
Our rule: copy the guard idea (our own small `iphoneTraps` test over frontend/src), run e2e in Chrome + WebKit, and
spot-check the sheet, GPS and field taps on the iPhone simulator before sign-off.
