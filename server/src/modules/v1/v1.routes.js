// The final-exam contract (/api/v1). Every route reuses the midterm controllers and services;
// the midterm routes under /api stay as they were.
import { Router } from 'express';
import { authenticate, verifyAccessToken } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { idParams, Joi, page } from '../../utils/joi.js';
import { authLimiter } from '../auth/auth.routes.js';
import { loginSchema } from '../auth/auth.schema.js';
import * as authService from '../auth/auth.service.js';
import * as equipment from '../equipment/equipment.controller.js';
import * as loans from '../loans/loans.controller.js';
import { GUEST, signSocketTicket, TICKET_TTL_SECONDS } from '../../realtime/tickets.js';
import { ApiError } from '../../utils/ApiError.js';
import { createBookingSchema, listLoansQuery, quantity, statusBody, statusQuery } from '../loans/loans.schema.js';
import * as insights from '../insights/insights.service.js';
import * as waitlist from '../waitlist/waitlist.service.js';

export const MAX_LIMIT = 50;

const resourceId = Joi.string().hex().length(24).required().messages({
  'any.required': 'Choose an item',
  'string.empty': 'Choose an item',
  'string.hex': 'Resource id is invalid',
  'string.length': 'Resource id is invalid',
});
const waitlistBody = Joi.object({ resourceId, quantity: quantity.optional().default(1) });
const resourceParams = Joi.object({ resourceId });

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

// A short-lived ticket for the Socket.IO handshake, so the access token never goes to the socket.
// With a valid Bearer token the ticket carries the user (own-loan events); without one it is a
// guest ticket (availability broadcasts only); a bad token is refused rather than downgraded.
v1Router.post('/socket-ticket', (req, res, next) => {
  const header = req.headers.authorization || '';
  let user = GUEST;
  if (header) {
    try {
      if (!header.startsWith('Bearer ')) throw new Error('not bearer');
      user = verifyAccessToken(header.slice(7));
    } catch {
      return next(ApiError.unauthorized('Invalid or expired access token', 'INVALID_TOKEN'));
    }
  }
  res.json({ success: true, ticket: signSocketTicket(user), expiresIn: TICKET_TTL_SECONDS });
});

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

// Waitlist: a student queues for an item that has too few free units and is told live
// (waitlist:available) when units come back, in first-come order.
v1Router.get(
  '/waitlist/mine',
  ...studentOnly,
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: await waitlist.listMyWaitlist(req.user.id) });
  }),
);
v1Router.post(
  '/waitlist',
  ...studentOnly,
  validate({ body: waitlistBody }),
  asyncHandler(async (req, res) => {
    const { entry, created } = await waitlist.joinWaitlist(
      req.body.resourceId,
      req.body.quantity,
      req.user,
    );
    res.status(created ? 201 : 200).json({ success: true, data: entry });
  }),
);
v1Router.delete(
  '/waitlist/:resourceId',
  ...studentOnly,
  validate({ params: resourceParams }),
  asyncHandler(async (req, res) => {
    await waitlist.leaveWaitlist(req.params.resourceId, req.user.id);
    res.status(204).end();
  }),
);

// Staff insights (aggregation pipelines) and a live reminder for an overdue loan.
v1Router.get(
  '/insights',
  ...staffOnly,
  asyncHandler(async (_req, res) => {
    res.json({ success: true, data: await insights.getInsights() });
  }),
);
v1Router.post(
  '/bookings/:id/remind',
  ...staffOnly,
  validate({ params: idParams }),
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: await insights.remindOverdue(req.params.id, req.user) });
  }),
);
