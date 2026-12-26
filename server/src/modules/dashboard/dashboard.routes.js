import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ok } from '../../utils/serializers.js';
import { getStats } from './dashboard.service.js';

export const dashboardRouter = Router();

dashboardRouter.get(
  '/stats',
  authenticate,
  asyncHandler(async (req, res) => ok(res, await getStats(req.user))),
);
