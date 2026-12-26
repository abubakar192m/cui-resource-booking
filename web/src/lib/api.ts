// Server-side client for the Express API. Import it only from Server Components, Route
// Handlers and server actions: it reads API_BASE_URL and can carry the user's access token.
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

export async function apiFetch<T>(path: string, options: ApiOptions = {}): Promise<T> {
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
  return json as T;
}
