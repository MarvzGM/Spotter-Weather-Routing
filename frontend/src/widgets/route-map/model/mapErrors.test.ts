// The map's error filter (T9 console sweep): while the browser is offline, a tile or style request that never
// reached the server (MapLibre's AJAXError with status 0) is expected — the offline notice already says so — and
// stays out of the console. Every other map error is still logged.
import { describe, expect, it } from 'vitest';
import { isOfflineFetchError } from './mapErrors';

const ajax = (status: number) => Object.assign(new Error(`AJAXError: Failed to fetch (${status}): https://tiles.openfreemap.org/x.pbf`), { status });

describe('isOfflineFetchError', () => {
  it('is true only for a request that never got an answer while offline', () => {
    expect(isOfflineFetchError(ajax(0), false)).toBe(true);
  });
  it('is false online, for a real HTTP error, and for any other error', () => {
    expect(isOfflineFetchError(ajax(0), true)).toBe(false);
    expect(isOfflineFetchError(ajax(404), false)).toBe(false);
    expect(isOfflineFetchError(new Error('style is not done loading'), false)).toBe(false);
    expect(isOfflineFetchError(undefined, false)).toBe(false);
  });
});
