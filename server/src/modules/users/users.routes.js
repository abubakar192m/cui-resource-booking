import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ok } from '../../utils/serializers.js';
import * as service from './users.service.js';

const role = z
  .string()
  .transform((r) => r.toUpperCase())
  .pipe(z.enum(['STUDENT', 'STAFF', 'ADMIN'], { message: 'Role must be student, staff or admin' }));

const listQuery = z.object({
  search: z.string().trim().max(100).optional(),
  role: role.optional(),
});

export const usersRouter = Router();

usersRouter.use(authenticate, authorize('ADMIN'));

usersRouter.get(
  '/',
  validate({ query: listQuery }),
  asyncHandler(async (req, res) => ok(res, await service.listUsers(req.validated.query))),
);

usersRouter.patch(
  '/:id/role',
  validate({ params: z.object({ id: z.string().min(1).max(64) }), body: z.object({ role }) }),
  asyncHandler(async (req, res) =>
    ok(res, await service.changeRole(req.params.id, req.body.role, req.user)),
  ),
);
