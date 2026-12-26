import mongoose from 'mongoose';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';

// Every error body has a top-level `message`, plus a `code` and the request's correlation id.
const send = (res, status, code, message, details) =>
  res.status(status).json({
    success: false,
    message,
    code,
    correlationId: res.req?.correlationId,
    ...(details !== undefined && { details }),
  });

export function notFoundHandler(req, res) {
  send(res, 404, 'ROUTE_NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`);
}

// Express identifies error handlers by arity, so _next must stay in the signature.
export function errorHandler(err, req, res, _next) {
  if (err instanceof ApiError) return send(res, err.status, err.code, err.message, err.details);

  if (err.isJoi) {
    return send(
      res,
      422,
      'VALIDATION_ERROR',
      err.details[0]?.message || 'Invalid input',
      err.details.map((d) => ({ path: d.path.join('.'), message: d.message })),
    );
  }

  if (err instanceof mongoose.Error.CastError) {
    return send(res, 404, 'NOT_FOUND', 'Resource not found');
  }
  if (err instanceof mongoose.Error.ValidationError) {
    const issues = Object.values(err.errors);
    return send(
      res,
      422,
      'VALIDATION_ERROR',
      issues[0]?.message || 'Invalid input',
      issues.map((i) => ({ path: i.path, message: i.message })),
    );
  }
  if (err.code === 11000) {
    return send(res, 409, 'CONFLICT', 'A record with this value already exists', {
      fields: Object.keys(err.keyPattern ?? {}),
    });
  }
  // 121 = the collection validator refused the write (the stock invariants).
  if (err.code === 121) {
    return send(res, 409, 'CONSTRAINT_VIOLATION', 'The change would violate an inventory rule');
  }

  if (err.type === 'entity.parse.failed')
    return send(res, 400, 'INVALID_JSON', 'Malformed JSON body');
  if (err.type === 'entity.too.large')
    return send(res, 413, 'PAYLOAD_TOO_LARGE', 'Request body too large');

  logger.error({ err, method: req.method, path: req.originalUrl }, 'unhandled error');
  return send(res, 500, 'INTERNAL_ERROR', 'Something went wrong');
}
