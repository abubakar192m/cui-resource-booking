import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { Joi, page } from '../../utils/joi.js';
import { ok } from '../../utils/serializers.js';
import { listActivity } from './activity.service.js';

const listQuery = Joi.object({
  page,
  pageSize: Joi.number().integer().min(1).max(100).default(20),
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
