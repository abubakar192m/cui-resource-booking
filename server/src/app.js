import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { isDbUp } from './config/db.js';
import { isRedisReady, redis } from './config/redis.js';
import { correlationId } from './middleware/correlationId.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { requestLogger } from './middleware/requestLogger.js';
import { graphqlMiddleware } from './graphql/index.js';
import { metricsHandler, metricsMiddleware } from './metrics.js';
import { activityRouter } from './modules/activity/activity.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { dashboardRouter } from './modules/dashboard/dashboard.routes.js';
import { equipmentRouter } from './modules/equipment/equipment.routes.js';
import { loansRouter } from './modules/loans/loans.routes.js';
import { usersRouter } from './modules/users/users.routes.js';
import { v1Router } from './modules/v1/v1.routes.js';
import { asyncHandler } from './utils/asyncHandler.js';

const openApiDoc = JSON.parse(fs.readFileSync(path.join(env.serverRoot, 'openapi.json'), 'utf8'));

export function createApp() {
  const app = express();
  app.set('trust proxy', env.trustProxy);
  app.disable('x-powered-by');
  // First, so every log line and error body of the request carries the id.
  app.use(correlationId);
  app.use(metricsMiddleware);

  // Swagger UI ships inline bootstrapping, so it is mounted before the strict CSP.
  app.use(
    '/api/docs',
    helmet({ contentSecurityPolicy: false }),
    swaggerUi.serve,
    swaggerUi.setup(openApiDoc, { customSiteTitle: 'CUI ResourceHub API' }),
  );
  app.get('/api/openapi.json', (_req, res) => res.json(openApiDoc));

  app.use((_req, res, next) => {
    res.set('X-Instance-Id', env.instanceId);
    next();
  });
  app.use(helmet());
  app.use(
    cors({
      origin: env.clientUrl,
      credentials: true,
      exposedHeaders: ['X-Cache', 'X-Instance-Id', 'X-Correlation-Id'],
    }),
  );
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.use(requestLogger);

  app.get('/metrics', asyncHandler(metricsHandler));

  // Liveness for the hosting platform (Render health check path).
  app.get(
    '/health',
    asyncHandler(async (_req, res) => {
      const mongodb = (await isDbUp()) ? 'up' : 'down';
      let redisState = 'down';
      try {
        if (isRedisReady() && (await redis.ping()) === 'PONG') redisState = 'up';
      } catch {
        /* reported as down */
      }
      // Redis is a cache, so the API is healthy without it; MongoDB is required.
      const healthy = mongodb === 'up';
      res.status(healthy ? 200 : 503).json({
        status: healthy ? 'healthy' : 'unhealthy',
        uptime: Math.round(process.uptime() * 10) / 10,
        timestamp: new Date().toISOString(),
        dependencies: { mongodb, redis: redisState },
      });
    }),
  );

  app.get(
    '/api/health',
    asyncHandler(async (_req, res) => {
      const status = { instance: env.instanceId, db: 'down', redis: 'down' };
      if (await isDbUp()) status.db = 'up';
      try {
        if (isRedisReady() && (await redis.ping()) === 'PONG') status.redis = 'up';
      } catch {
        /* reported below */
      }
      const healthy = status.db === 'up';
      res.status(healthy ? 200 : 503).json({ success: healthy, data: status });
    }),
  );

  app.use('/graphql', graphqlMiddleware());
  app.use('/api/v1', v1Router);
  app.use('/api/auth', authRouter);
  app.use('/api/equipment', equipmentRouter);
  app.use('/api/loans', loansRouter);
  app.use('/api/bookings', loansRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/activity', activityRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
