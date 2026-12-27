// x-correlation-id: kept when well formed, otherwise a new UUID. Middleware sets it on every
// request; this is the fallback for code reached without it.
export const VALID_CORRELATION_ID = /^[\w.-]{1,64}$/;

export function correlationIdOf(req: Request): string {
  const id = req.headers.get('x-correlation-id');
  return id && VALID_CORRELATION_ID.test(id) ? id : crypto.randomUUID();
}
