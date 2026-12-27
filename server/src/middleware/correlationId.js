import crypto from 'node:crypto';
import { requestContext } from '../utils/requestContext.js';

const VALID_ID = /^[\w.-]{1,64}$/;

// Reuses a well-formed incoming x-correlation-id (e.g. from the Next.js app) or creates one,
// echoes it on the response, and keeps it in AsyncLocalStorage for the rest of the request.
export function correlationId(req, res, next) {
  const incoming = req.get('x-correlation-id');
  const id = incoming && VALID_ID.test(incoming) ? incoming : crypto.randomUUID();
  req.correlationId = id;
  res.set('x-correlation-id', id);
  requestContext.run({ correlationId: id }, next);
}
