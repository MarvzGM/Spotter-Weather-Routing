// The one API client (plan T6a): every call resolves to {ok,data} or {ok,error} and never throws to the UI.
import { describe, expect, it, vi } from 'vitest';
import { makeApi, readError } from './client';

type Reply = { status: number; body?: unknown; headers?: Record<string, string> } | 'network-error' | 'hang';

function fakeFetch(replies: Reply[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = vi.fn((url: string, init: RequestInit) => {
    calls.push({ url, init });
    const r = replies.shift() ?? { status: 200, body: {} };
    if (r === 'network-error') return Promise.reject(new TypeError('Failed to fetch'));
    if (r === 'hang') {
      return new Promise<Response>((_, reject) => {
        init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      });
    }
    return Promise.resolve(new Response(JSON.stringify(r.body ?? {}), {
      status: r.status, headers: { 'Content-Type': 'application/json', ...(r.headers ?? {}) },
    }));
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, calls };
}

const noSleep = () => Promise.resolve();

describe('makeApi', () => {
  it('returns data on success', async () => {
    const { fetchImpl, calls } = fakeFetch([{ status: 200, body: { status: 'ok' } }]);
    const api = makeApi({ fetchImpl, sleep: noSleep });
    expect(await api.get('/health')).toEqual({ ok: true, data: { status: 'ok' } });
    expect(calls[0]!.url).toBe('/api/health');
  });

  it('sends query values encoded and a JSON body on POST', async () => {
    const { fetchImpl, calls } = fakeFetch([{ status: 200 }, { status: 200 }]);
    const api = makeApi({ fetchImpl, sleep: noSleep });
    await api.get('/geocode', { q: 'St. Louis?x=1' });
    await api.post('/trips', { a: 1 });
    expect(calls[0]!.url).toBe('/api/geocode?q=St.+Louis%3Fx%3D1');
    expect(calls[1]!.init.method).toBe('POST');
    expect(calls[1]!.init.body).toBe('{"a":1}');
  });

  it('turns an error envelope into a typed error with the request id from the header', async () => {
    const { fetchImpl } = fakeFetch([{ status: 400, headers: { 'X-Request-Id': 'abcdef1234567890' },
      body: { code: 'invalid', message: 'Check the highlighted fields.', fields: { load_lb: ['Too heavy'] }, request_id: 'abcdef1234567890' } }]);
    const r = await makeApi({ fetchImpl, sleep: noSleep }).post('/trips', {});
    expect(r).toEqual({ ok: false, error: { code: 'invalid', message: 'Check the highlighted fields.',
      fields: { load_lb: ['Too heavy'] }, requestId: 'abcdef1234567890', status: 400 } });
  });

  it('retries a GET after 200 ms and 400 ms on a network error or a 5xx', async () => {
    const { fetchImpl, calls } = fakeFetch(['network-error', { status: 502 }, { status: 200, body: [1] }]);
    const waits: number[] = [];
    const api = makeApi({ fetchImpl, sleep: (ms) => { waits.push(ms); return Promise.resolve(); } });
    expect(await api.get('/geocode', { q: 'Chi' })).toEqual({ ok: true, data: [1] });
    expect(calls).toHaveLength(3);
    expect(waits).toEqual([200, 400]);
  });

  it('never resends a POST', async () => {
    const { fetchImpl, calls } = fakeFetch([{ status: 502, body: { code: 'provider_error', message: 'x' } }]);
    const r = await makeApi({ fetchImpl, sleep: noSleep }).post('/trips', {});
    expect(calls).toHaveLength(1);
    expect(r.ok).toBe(false);
  });

  it('times out after 30 s and does not retry a timeout', async () => {
    vi.useFakeTimers();
    try {
      const { fetchImpl, calls } = fakeFetch(['hang']);
      const pending = makeApi({ fetchImpl, sleep: noSleep }).get('/geocode', { q: 'Chi' });
      await vi.advanceTimersByTimeAsync(30_000);
      expect(await pending).toEqual({ ok: false, error: { code: 'timeout', message: expect.any(String), requestId: '' } });
      expect(calls).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a newer call with the same key aborts the older one', async () => {
    const { fetchImpl } = fakeFetch(['hang', { status: 200, body: ['new'] }]);
    const api = makeApi({ fetchImpl, sleep: noSleep });
    const older = api.get('/geocode', { q: 'Chi' }, { key: 'place-search' });
    const newer = api.get('/geocode', { q: 'Chic' }, { key: 'place-search' });
    expect(await older).toEqual({ ok: false, error: { code: 'aborted', message: expect.any(String), requestId: '' } });
    expect(await newer).toEqual({ ok: true, data: ['new'] });
  });

  it('a non-JSON failure still resolves as an error, never a throw', async () => {
    const fetchImpl = vi.fn(() => Promise.resolve(new Response('<html>gateway</html>', { status: 504 }))) as unknown as typeof fetch;
    const r = await makeApi({ fetchImpl, sleep: noSleep, retryDelaysMs: [] }).get('/health');
    expect(r).toEqual({ ok: false, error: { code: 'server_error', message: expect.any(String), requestId: '', status: 504 } });
  });
});

describe('readError', () => {
  it("gives the server's plain words and the first 8 characters of the request id", () => {
    expect(readError({ code: 'provider_busy', message: 'Busy — try again in a minute.', requestId: 'abcdef1234567890' }))
      .toBe('Busy — try again in a minute. (ref abcdef12)');
  });
  it('falls back to its own words when the client saw the failure', () => {
    expect(readError({ code: 'network', message: '', requestId: '' }))
      .toBe('Could not reach the server — check your connection and try again.');
  });
  it('uses the server message for field errors and has no ref when there is no id', () => {
    expect(readError({ code: 'no_route', message: 'No truck route between these places.', requestId: '' }))
      .toBe('No truck route between these places.');
  });
});
