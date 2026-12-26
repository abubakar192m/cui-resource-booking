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
