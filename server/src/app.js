import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { isRedisReady, redis } from './config/redis.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { activityRouter } from './modules/activity/activity.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { dashboardRouter } from './modules/dashboard/dashboard.routes.js';
import { equipmentRouter } from './modules/equipment/equipment.routes.js';
import { loansRouter } from './modules/loans/loans.routes.js';
import { usersRouter } from './modules/users/users.routes.js';
import { asyncHandler } from './utils/asyncHandler.js';

const openApiDoc = YAML.parse(fs.readFileSync(path.join(env.serverRoot, 'openapi.yaml'), 'utf8'));

export function createApp() {
  const app = express();
  app.set('trust proxy', env.trustProxy);
  app.disable('x-powered-by');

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
      exposedHeaders: ['X-Cache', 'X-Instance-Id'],
    }),
  );
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  if (!env.isTest) {
    app.use(morgan(env.isProd ? 'combined' : 'dev', { skip: (req) => req.path === '/api/health' }));
  }

  app.get(
    '/api/health',
    asyncHandler(async (_req, res) => {
      const status = { instance: env.instanceId, db: 'down', redis: 'down' };
      try {
        await prisma.$queryRaw`SELECT 1`;
        status.db = 'up';
      } catch {
        /* reported below */
      }
      try {
        if (isRedisReady() && (await redis.ping()) === 'PONG') status.redis = 'up';
      } catch {
        /* reported below */
      }
      const healthy = status.db === 'up';
      res.status(healthy ? 200 : 503).json({ success: healthy, data: status });
    }),
  );

  app.use('/api/auth', authRouter);
  app.use('/api/equipment', equipmentRouter);
  app.use('/api/loans', loansRouter);
  app.use('/api/bookings', loansRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/activity', activityRouter);

  app.use('/api', notFoundHandler);
  app.use(errorHandler);
  return app;
}
