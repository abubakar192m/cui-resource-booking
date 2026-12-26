// The final-exam contract (/api/v1). Every route reuses the midterm controllers and services;
// the midterm routes under /api stay as they were.
import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { idParams, Joi, page } from '../../utils/joi.js';
import { authLimiter } from '../auth/auth.routes.js';
import { loginSchema } from '../auth/auth.schema.js';
import * as authService from '../auth/auth.service.js';
import * as equipment from '../equipment/equipment.controller.js';
import * as loans from '../loans/loans.controller.js';
import { createBookingSchema, listLoansQuery, statusBody, statusQuery } from '../loans/loans.schema.js';

export const MAX_LIMIT = 50;

const resourcesQuery = Joi.object({
  page,
  // Values above the maximum are reduced to it rather than rejected.
  limit: Joi.number()
    .integer()
    .min(1)
    .default(12)
    .custom((value) => Math.min(value, MAX_LIMIT)),
  q: Joi.string().trim().max(100).allow(''),
});

const studentOnly = [authenticate, authorize('STUDENT')];
// Admin keeps every staff permission on the API (roles are student < staff < admin).
const staffOnly = [authenticate, authorize('STAFF', 'ADMIN')];

export const v1Router = Router();

v1Router.post(
  '/auth/login',
  authLimiter,
  validate({ body: loginSchema }),
  asyncHandler(async (req, res) => {
    const { accessToken, user } = await authService.login(req.body);
    res.json({ success: true, accessToken, user });
  }),
);

v1Router.get('/resources', validate({ query: resourcesQuery }), asyncHandler(equipment.listResources));
v1Router.get('/resources/:id', validate({ params: idParams }), asyncHandler(equipment.getOne));

// '/bookings/mine' is declared before any '/bookings/:id' route.
v1Router.get(
  '/bookings/mine',
  ...studentOnly,
  validate({ query: statusQuery }),
  asyncHandler(loans.listMine),
);
v1Router.get(
  '/bookings',
  ...staffOnly,
  validate({ query: listLoansQuery }),
  asyncHandler(loans.list),
);
v1Router.post(
  '/bookings',
  ...studentOnly,
  validate({ body: createBookingSchema }),
  asyncHandler(loans.createBooking),
);
v1Router.patch(
  '/bookings/:id/status',
  ...staffOnly,
  validate({ params: idParams, body: statusBody }),
  asyncHandler(loans.changeStatus),
);
// Same rule as the midterm cancel route: the owning student (others get 404) or staff.
v1Router.patch(
  '/bookings/:id/cancel',
  authenticate,
  validate({ params: idParams }),
  asyncHandler(loans.transition('CANCELLED')),
);
