# Routing API choice (researched 2026-12-11 with the web-scraper skill)

Need: 3 route options for long US truck trips, ideally truck-aware (load weight), free, no card.

| API | 3 routes for long trips? | Truck / weight | Free tier | Verdict |
|---|---|---|---|---|
| OpenRouteService | **No** — "Distance (alternative & round trip) | 100 km" ([restrictions](https://openrouteservice.org/restrictions/)) | driving-hgv | 2,000/day | Out: alternatives capped at 100 km |
| TomTom Routing | Yes — `maxAlternatives` "range 0-5" | `travelMode=truck`, `vehicleWeight` (kg), `vehicleCommercial`, `departAt` ([calculate-route](https://developer.tomtom.com/routing-api/documentation/tomtom-maps/calculate-route)) | Routing 20K/month, Geocoding 20K/month, "no credit card needed" ([pricing](https://developer.tomtom.com/pricing)) | **Pick** |
| Mapbox Directions | Yes (alternatives=true, up to 3) | `max_weight` (tonnes) on driving profiles, no truck profile ([docs](https://docs.mapbox.com/api/navigation/directions/)) | 100K/month | Runner-up; needs card on signup |
| GraphHopper | `algorithm=alternative_route` | truck is a paid profile | 500 credits/day, no card ([pricing](https://www.graphhopper.com/pricing/)) | Free tier too small (alternatives cost extra credits) |
| HERE Routing v8 | Yes | truck mode | pricing page needs JS / sales contact | Signup friction |
| OSRM demo | `alternatives=true` | car only, demo server with usage policy ([wiki](https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server)) | none | Fallback only |

Decision pending Marvin's OK: TomTom for routing + geocoding. If TomTom returns fewer than 3 routes
(short trips), we ask with `alternativeType=anyRoute`; the README states this limit.
