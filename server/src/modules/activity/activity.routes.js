import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ok } from '../../utils/serializers.js';
import { listActivity } from './activity.service.js';

const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const activityRouter = Router();

activityRouter.get(
  '/',
  authenticate,
  authorize('STAFF', 'ADMIN'),
  validate({ query: listQuery }),
  asyncHandler(async (req, res) => {
    const { items, meta } = await listActivity(req.validated.query);
    ok(res, items, { meta });
  }),
);
