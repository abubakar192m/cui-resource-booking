import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../../config/env.js';
import { authenticate } from '../../middleware/authenticate.js';
import { RedisRateLimitStore } from '../../middleware/rateLimitStore.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as controller from './auth.controller.js';
import { loginSchema, registerSchema } from './auth.schema.js';

// In production every login reaches the API from the Next.js server, so an IP-only key
// would let one person's typos lock out everybody. The key is the account plus the IP.
export const loginKey = (req) => {
  const account = String(req.body?.username ?? req.body?.email ?? '')
    .trim()
    .toLowerCase()
    .slice(0, 120);
  return `${account}|${req.ip}`;
};

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.authRateLimit,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: loginKey,
  store: new RedisRateLimitStore('ratelimit:auth:'),
  handler: (req, res) =>
    res.status(429).json({
      success: false,
      message: 'Too many attempts, please try again in a few minutes',
      code: 'TOO_MANY_REQUESTS',
      correlationId: req.correlationId,
    }),
});

export const authRouter = Router();

authRouter.post(
  '/register',
  authLimiter,
  validate({ body: registerSchema }),
  asyncHandler(controller.register),
);
authRouter.post(
  '/login',
  authLimiter,
  validate({ body: loginSchema }),
  asyncHandler(controller.login),
);
authRouter.post('/refresh', asyncHandler(controller.refresh));
authRouter.post('/logout', asyncHandler(controller.logout));
authRouter.get('/me', authenticate, asyncHandler(controller.me));
