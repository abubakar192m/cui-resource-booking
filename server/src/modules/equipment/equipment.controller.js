import { ok } from '../../utils/serializers.js';
import * as service from './equipment.service.js';

// Public routes have no req.user, and are treated like a student: active items only.
const isStaff = (user) => user?.role === 'STAFF' || user?.role === 'ADMIN';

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

// GET /api/v1/resources?page=&limit=&q= (public). Same service and cache as GET /api/equipment;
// only the query names and the meta shape follow the exam contract.
export async function listResources(req, res) {
  const { page, limit, q } = req.validated.query;
  const { items, meta, cacheStatus } = await service.listEquipment(
    { search: q, page, pageSize: limit, sort: 'name' },
    { canSeeInactive: false },
  );
  res.set('X-Cache', cacheStatus);
  res.json({
    success: true,
    data: items,
    meta: { page, limit, total: meta.total, totalPages: meta.totalPages },
  });
}
