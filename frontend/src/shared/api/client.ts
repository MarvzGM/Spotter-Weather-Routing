// The one API client (plan T6a, the Parking App's makeApi pattern rebuilt here). Every call resolves to
// {ok:true,data} or {ok:false,error} and never throws to the UI. A 30 s timeout with one AbortController per
// call; a GET is retried after 200 ms and 400 ms on a network error or 5xx (a POST is never resent, a timeout
// never retried); a newer call with the same `key` aborts the older one; the request id is read from
// X-Request-Id (or the body) so readError can show its first 8 characters.

export type ApiError = {
  code: string;
  message: string;
  requestId: string;
  status?: number;
  fields?: Record<string, string[]>;
  retryAfter?: number;
};
export type Result<T> = { ok: true; data: T } | { ok: false; error: ApiError };
type Query = Record<string, string | number | boolean | undefined>;

export type ApiOptions = {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  retryDelaysMs?: number[];
  sleep?: (ms: number) => Promise<void>;
};

// Words only for failures the client itself sees; every server error carries its own plain message.
const PLAIN: Record<string, string> = {
  timeout: 'The server took too long to answer — try again.',
  network: 'Could not reach the server — check your connection and try again.',
  aborted: 'Cancelled.',
  server_error: 'Something went wrong on our side — try again.',
};
const RETRYABLE = new Set([500, 502, 504]);

function failure(code: string, requestId = '', extra: Partial<ApiError> = {}): { ok: false; error: ApiError } {
  return { ok: false, error: { code, message: PLAIN[code] ?? 'Something went wrong — try again.', requestId, ...extra } };
}

/** Plain words for an error (the server's own message first), with a short reference the user can quote. */
export function readError(error: ApiError): string {
  const words = error.message || PLAIN[error.code] || PLAIN.server_error!;
  return error.requestId ? `${words} (ref ${error.requestId.slice(0, 8)})` : words;
}

export function makeApi(options: ApiOptions = {}) {
  const {
    baseUrl = '/api',
    fetchImpl = (...args: Parameters<typeof fetch>) => fetch(...args),
    timeoutMs = 30_000,
    retryDelaysMs = [200, 400],
    sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)),
  } = options;
  const inFlight = new Map<string, AbortController>();

  async function once<T>(url: string, init: RequestInit, key?: string): Promise<Result<T> & { retry?: boolean }> {
    if (key) inFlight.get(key)?.abort('replaced');
    const controller = new AbortController();
    if (key) inFlight.set(key, controller);
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort('timeout'); }, timeoutMs);
    try {
      const response = await fetchImpl(url, { ...init, signal: controller.signal });
      const requestId = response.headers.get('X-Request-Id') ?? '';
      let body: unknown = null;
      try { body = await response.json(); } catch { body = null; }
      if (response.ok) return { ok: true, data: body as T };
      const env = (body ?? {}) as { code?: string; message?: string; fields?: Record<string, string[]>; retry_after?: number; request_id?: string };
      const id = requestId || env.request_id || '';
      const extra: Partial<ApiError> = { status: response.status };
      if (env.fields) extra.fields = env.fields;
      if (env.retry_after !== undefined) extra.retryAfter = env.retry_after;
      const result = env.code
        ? { ok: false as const, error: { code: env.code, message: env.message ?? '', requestId: id, ...extra } }
        : failure('server_error', id, extra);
      return { ...result, retry: RETRYABLE.has(response.status) };
    } catch {
      if (timedOut) return failure('timeout');
      if (controller.signal.aborted) return failure('aborted');
      return { ...failure('network'), retry: true };
    } finally {
      clearTimeout(timer);
      if (key && inFlight.get(key) === controller) inFlight.delete(key);
    }
  }

  async function get<T>(path: string, query: Query = {}, opts: { key?: string } = {}): Promise<Result<T>> {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) if (v !== undefined) params.set(k, String(v));
    const qs = params.toString();
    const url = `${baseUrl}${path}${qs ? `?${qs}` : ''}`;
    for (let attempt = 0; ; attempt++) {
      const { retry, ...result } = await once<T>(url, { method: 'GET' }, opts.key);
      if (result.ok || !retry || attempt >= retryDelaysMs.length) return result as Result<T>;
      await sleep(retryDelaysMs[attempt]!);
    }
  }

  async function post<T>(path: string, body: unknown): Promise<Result<T>> {
    const { retry: _never, ...result } = await once<T>(`${baseUrl}${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    return result as Result<T>;
  }

  return { get, post };
}

export type Api = ReturnType<typeof makeApi>;
