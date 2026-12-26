import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as loans from '../loans/loans.controller.js';
import { createLoanSchema, statusQuery } from '../loans/loans.schema.js';
import * as controller from './equipment.controller.js';
import {
  createEquipmentSchema,
  idParams,
  listQuery,
  updateEquipmentSchema,
} from './equipment.schema.js';

const staffOnly = authorize('STAFF', 'ADMIN');

export const equipmentRouter = Router();

equipmentRouter.use(authenticate);

equipmentRouter.get('/', validate({ query: listQuery }), asyncHandler(controller.list));
equipmentRouter.get('/categories', asyncHandler(controller.categories));
equipmentRouter.get('/:id', validate({ params: idParams }), asyncHandler(controller.getOne));
equipmentRouter.get(
  '/:id/available',
  validate({ params: idParams }),
  asyncHandler(controller.availability),
);

equipmentRouter.post(
  '/',
  staffOnly,
  validate({ body: createEquipmentSchema }),
  asyncHandler(controller.create),
);
equipmentRouter.put(
  '/:id',
  staffOnly,
  validate({ params: idParams, body: updateEquipmentSchema }),
  asyncHandler(controller.update),
);
equipmentRouter.delete(
  '/:id',
  staffOnly,
  validate({ params: idParams }),
  asyncHandler(controller.remove),
);

for (const nested of ['loans', 'bookings']) {
  equipmentRouter.post(
    `/:id/${nested}`,
    authorize('STUDENT'),
    validate({ params: idParams, body: createLoanSchema }),
    asyncHandler(loans.create),
  );
  equipmentRouter.get(
    `/:id/${nested}`,
    staffOnly,
    validate({ params: idParams, query: statusQuery }),
    asyncHandler(loans.listForEquipment),
  );
}
