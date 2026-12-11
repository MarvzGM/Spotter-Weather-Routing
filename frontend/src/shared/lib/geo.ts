// Geo maths with no business meaning.
const EARTH_RADIUS_MI = 3958.7613;
const rad = (deg: number) => (deg * Math.PI) / 180;

export interface LatLon { lat: number; lon: number }

/** A point with the words that name it. */
export interface NamedPoint extends LatLon { label: string }

/** A finite latitude/longitude pair inside the globe's range. */
export function isLatLon(v: { lat: unknown; lon: unknown }): v is LatLon {
  return typeof v.lat === 'number' && Number.isFinite(v.lat) && Math.abs(v.lat) <= 90
    && typeof v.lon === 'number' && Number.isFinite(v.lon) && Math.abs(v.lon) <= 180;
}

/** Great-circle distance in miles (haversine), the same formula the server uses. */
export function distanceMiles(a: LatLon, b: LatLon): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_MI * Math.asin(Math.min(1, Math.sqrt(h)));
}
