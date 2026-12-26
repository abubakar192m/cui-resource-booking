import { ok } from '../../utils/serializers.js';
import * as service from './loans.service.js';

export async function create(req, res) {
  ok(res, await service.createLoan(req.params.id, req.body, req.user), { status: 201 });
}

export async function listForEquipment(req, res) {
  ok(res, await service.listLoansForEquipment(req.params.id, req.validated.query));
}

export async function list(req, res) {
  const { items, meta } = await service.listLoans(req.validated.query);
  ok(res, items, { meta });
}

export async function listMine(req, res) {
  ok(res, await service.listMyLoans(req.user.id, req.validated.query));
}

export async function getOne(req, res) {
  ok(res, await service.getLoan(req.params.id, req.user));
}

export const transition = (nextStatus) => async (req, res) => {
  ok(res, await service.transitionLoan(req.params.id, nextStatus, req.user));
};

// POST /api/v1/bookings: the item id comes from the body instead of the URL.
export async function createBooking(req, res) {
  ok(res, await service.createLoan(req.body.resourceId, req.body, req.user), { status: 201 });
}

// PATCH /api/v1/bookings/:id/status { status }: the same forward-only transition as
// the midterm /confirm, /complete and /cancel routes.
export async function changeStatus(req, res) {
  ok(res, await service.transitionLoan(req.params.id, req.body.status, req.user));
}
