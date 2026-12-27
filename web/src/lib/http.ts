// Browser side: calls this site's own Route Handlers (same origin, session cookie sent).

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
    public readonly correlationId?: string,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export async function requestJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
      },
    });
  } catch {
    throw new HttpError(0, 'You appear to be offline. Check your connection and try again.');
  }

  const body = (await res.json().catch(() => null)) as
    | { message?: string; code?: string; correlationId?: string }
    | null;
  if (!res.ok) {
    throw new HttpError(
      res.status,
      body?.message || `Request failed (${res.status}).`,
      body?.code,
      body?.correlationId ?? res.headers.get('x-correlation-id') ?? undefined,
    );
  }
  return body as T;
}

// 4xx answers will not change by asking again; network errors and 5xx may.
export const isRetryable = (error: unknown) =>
  !(error instanceof HttpError && error.status >= 400 && error.status < 500);
