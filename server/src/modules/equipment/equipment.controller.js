import { ok } from '../../utils/serializers.js';
import * as service from './equipment.service.js';

const isStaff = (user) => user.role === 'STAFF' || user.role === 'ADMIN';

export async function list(req, res) {
  const { items, meta, cacheStatus } = await service.listEquipment(req.validated.query, {
    canSeeInactive: isStaff(req.user),
  });
  res.set('X-Cache', cacheStatus);
  ok(res, items, { meta });
}

export async function categories(_req, res) {
  const { categories, cacheStatus } = await service.getCategories();
  res.set('X-Cache', cacheStatus);
  ok(res, categories);
}

export async function getOne(req, res) {
  const { item, cacheStatus } = await service.getEquipment(req.params.id, {
    canSeeInactive: isStaff(req.user),
  });
  res.set('X-Cache', cacheStatus);
  ok(res, item);
}

export async function availability(req, res) {
  ok(res, await service.getAvailability(req.params.id));
}

export async function create(req, res) {
  ok(res, await service.createEquipment(req.body, req.user), { status: 201 });
}

export async function update(req, res) {
  ok(res, await service.updateEquipment(req.params.id, req.body, req.user));
}

export async function remove(req, res) {
  await service.deactivateEquipment(req.params.id, req.user);
  res.status(204).end();
}
