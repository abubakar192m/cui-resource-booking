// Server-side client for the Express API. Import it only from Server Components, Route
// Handlers and server actions: it reads API_BASE_URL and can carry the user's access token.
import CircuitBreaker from 'opossum';
import { logger } from './logger';
import type { ApiErrorBody } from './types';

export const API_BASE_URL = (process.env.API_BASE_URL ?? 'http://localhost:4000').replace(/\/+$/, '');
const DEFAULT_TIMEOUT_MS = 8000;

// The API answered with an error status. `message` is the API's own text.
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly correlationId?: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// No answer at all (refused, DNS, timeout). Kept apart from ApiError so pages never mistake a
// sleeping API for "not found".
export class ApiUnreachableError extends Error {
  constructor(public readonly correlationId: string, options?: { cause?: unknown }) {
    super('The equipment service is not responding. Please try again in a moment.', options);
    this.name = 'ApiUnreachableError';
  }
}

export interface ApiOptions extends Omit<RequestInit, 'body' | 'headers'> {
  body?: unknown;
  token?: string;
  correlationId?: string;
  timeoutMs?: number;
}

async function rawApiFetch(path: string, options: ApiOptions = {}): Promise<unknown> {
  const {
    body,
    token,
    correlationId = crypto.randomUUID(),
    timeoutMs = DEFAULT_TIMEOUT_MS,
    ...init
  } = options;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'x-correlation-id': correlationId,
  };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (cause) {
    throw new ApiUnreachableError(correlationId, { cause });
  }

  const text = await res.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }

  if (!res.ok) {
    const err = (json ?? {}) as Partial<ApiErrorBody>;
    throw new ApiError(
      res.status,
      err.code ?? `HTTP_${res.status}`,
      err.message || `The equipment service answered ${res.status}.`,
      err.correlationId ?? res.headers.get('x-correlation-id') ?? correlationId,
      err.details,
    );
  }
  return json;
}

// Circuit breaker around every API call. When at least half of the last calls (5 or more in
// 30 s) failed, it opens: calls fail at once with ApiUnreachableError for 15 s instead of each
// waiting for a timeout, then one trial call decides whether it closes again.
// A 4xx (bad input, not found, 409 "Not enough units left") is the API working correctly and
// never counts as a failure; only 5xx answers and no answer at all do.
const breaker = new CircuitBreaker(rawApiFetch, {
  timeout: false, // rawApiFetch has its own AbortSignal timeout
  errorThresholdPercentage: 50,
  volumeThreshold: 5,
  rollingCountTimeout: 30_000,
  resetTimeout: Number(process.env.API_BREAKER_RESET_MS ?? 15_000),
  errorFilter: (err: unknown) => err instanceof ApiError && err.status < 500,
});
breaker.on('open', () => logger.warn({ breaker: 'open' }, 'API circuit opened: failing fast'));
breaker.on('halfOpen', () => logger.info({ breaker: 'half-open' }, 'API circuit half-open: trying one call'));
breaker.on('close', () => logger.info({ breaker: 'closed' }, 'API circuit closed'));

export const apiBreakerState = (): 'open' | 'half-open' | 'closed' =>
  breaker.opened ? 'open' : breaker.halfOpen ? 'half-open' : 'closed';

export async function apiFetch<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const correlationId = options.correlationId ?? crypto.randomUUID();
  try {
    return (await breaker.fire(path, { ...options, correlationId })) as T;
  } catch (err) {
    // Rejected by the open breaker without calling the API.
    if ((err as { code?: string } | null)?.code === 'EOPENBREAKER') {
      throw new ApiUnreachableError(correlationId, { cause: err });
    }
    throw err;
  }
}
