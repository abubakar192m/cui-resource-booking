import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';

const send = (res, status, code, message, details) =>
  res
    .status(status)
    .json({ success: false, code, message, ...(details !== undefined && { details }) });

export function notFoundHandler(req, res) {
  send(res, 404, 'ROUTE_NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`);
}

// Express identifies error handlers by arity, so _next must stay in the signature.
export function errorHandler(err, req, res, _next) {
  if (err instanceof ApiError) return send(res, err.status, err.code, err.message, err.details);

  if (err instanceof ZodError) {
    return send(
      res,
      400,
      'VALIDATION_ERROR',
      err.issues[0]?.message || 'Invalid input',
      err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2025') return send(res, 404, 'NOT_FOUND', 'Resource not found');
    if (err.code === 'P2002') {
      return send(res, 409, 'CONFLICT', 'A record with this value already exists', {
        fields: err.meta?.target,
      });
    }
    if (err.code === 'P2010' && /check constraint/i.test(err.message)) {
      return send(res, 409, 'CONSTRAINT_VIOLATION', 'The change would violate an inventory rule');
    }
  }

  if (err.type === 'entity.parse.failed')
    return send(res, 400, 'INVALID_JSON', 'Malformed JSON body');
  if (err.type === 'entity.too.large')
    return send(res, 413, 'PAYLOAD_TOO_LARGE', 'Request body too large');

  logger.error({ err, method: req.method, path: req.originalUrl }, 'unhandled error');
  return send(res, 500, 'INTERNAL_ERROR', 'Something went wrong');
}
