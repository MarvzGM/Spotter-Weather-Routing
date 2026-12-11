// Which map errors stay out of the console (T9 console sweep). MapLibre logs every failed tile, glyph or sprite
// request to the console when nobody handles its "error" event. While the browser is offline those failures are
// expected (the offline notice already tells the driver), so they alone are not logged; anything else still is.

/** A MapLibre request that never reached the server (AJAXError status 0) while the browser is offline. */
export function isOfflineFetchError(error: unknown, online: boolean): boolean {
  if (online || !(error instanceof Error)) return false;
  return (error as Error & { status?: unknown }).status === 0;
}
