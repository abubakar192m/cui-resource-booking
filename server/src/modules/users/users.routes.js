import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { idParams, Joi } from '../../utils/joi.js';
import { ok } from '../../utils/serializers.js';
import * as service from './users.service.js';

const role = Joi.string()
  .valid('STUDENT', 'STAFF', 'ADMIN')
  .insensitive()
  .messages({ 'any.only': 'Role must be student, staff or admin' });

const listQuery = Joi.object({
  search: Joi.string().trim().max(100).allow(''),
  role,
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
  validate({ params: idParams, body: Joi.object({ role: role.required() }) }),
  asyncHandler(async (req, res) =>
    ok(res, await service.changeRole(req.params.id, req.body.role, req.user)),
  ),
);
