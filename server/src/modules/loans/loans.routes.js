import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as controller from './loans.controller.js';
import { idParams, listLoansQuery, statusQuery } from './loans.schema.js';

const staffOnly = authorize('STAFF', 'ADMIN');
const byId = validate({ params: idParams });

export const loansRouter = Router();

loansRouter.use(authenticate);

loansRouter.get('/', staffOnly, validate({ query: listLoansQuery }), asyncHandler(controller.list));
// Registered before '/:id' so "me"/"my" are not treated as ids.
loansRouter.get(
  ['/me', '/my'],
  validate({ query: statusQuery }),
  asyncHandler(controller.listMine),
);
loansRouter.get('/:id', byId, asyncHandler(controller.getOne));

loansRouter.patch(
  ['/:id/confirm', '/:id/approve'],
  staffOnly,
  byId,
  asyncHandler(controller.transition('CONFIRMED')),
);
loansRouter.patch(
  '/:id/complete',
  staffOnly,
  byId,
  asyncHandler(controller.transition('COMPLETED')),
);
loansRouter.patch('/:id/cancel', byId, asyncHandler(controller.transition('CANCELLED')));
