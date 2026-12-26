import { prisma, TX_OPTIONS } from '../../config/prisma.js';
import { realtime } from '../../realtime/socket.js';
import { ApiError } from '../../utils/ApiError.js';
import { toEquipmentDto } from '../../utils/serializers.js';
import { logActivity } from '../activity/activity.service.js';
import * as cache from './equipment.cache.js';

const STATIC_SELECT = {
  id: true,
  name: true,
  description: true,
  category: true,
  location: true,
  imageUrl: true,
  totalQuantity: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
};

const ORDER_BY = {
  name: [{ name: 'asc' }],
  '-name': [{ name: 'desc' }],
  category: [{ category: 'asc' }, { name: 'asc' }],
  newest: [{ createdAt: 'desc' }],
};

const AVAILABLE_ONLY_LIMIT = 500;

const ACTIVE_LOAN_STATUSES = ['PENDING', 'CONFIRMED'];

function buildWhere({ search, category, includeInactive }) {
  const where = {};
  if (!includeInactive) where.isActive = true;
  if (category) where.category = { equals: category, mode: 'insensitive' };
  if (search) {
    where.OR = ['name', 'description', 'category', 'location'].map((field) => ({
      [field]: { contains: search, mode: 'insensitive' },
    }));
  }
  return where;
}

function normalizeListQuery(query, includeInactive) {
  const availableOnly = query.available === true;
  return {
    availableOnly,
    category: query.category ? query.category.toLowerCase() : '',
    includeInactive,
    // Available-only lists are paginated after the stock merge, so the cached entry is unpaged.
    page: availableOnly ? 0 : query.page,
    pageSize: availableOnly ? 0 : query.pageSize,
    search: query.search ? query.search.toLowerCase() : '',
    sort: query.sort,
  };
}

async function resolveStock(ids) {
  const stock = await cache.getStock(ids);
  const missing = ids.filter((id) => stock.get(id) === null || stock.get(id) === undefined);
  if (missing.length) {
    const rows = await prisma.equipment.findMany({
      where: { id: { in: missing } },
      select: { id: true, availableQuantity: true },
    });
    for (const row of rows) stock.set(row.id, row.availableQuantity);
    await cache.setStock(rows.map((r) => [r.id, r.availableQuantity]));
  }
  return stock;
}

export async function listEquipment(query, { canSeeInactive }) {
  const includeInactive = Boolean(canSeeInactive && query.includeInactive);
  const normalized = normalizeListQuery(query, includeInactive);
  const key = cache.listKey(normalized);

  let entry = await cache.getJson(key);
  const cacheStatus = entry ? 'HIT' : 'MISS';

  if (!entry) {
    const where = buildWhere(normalized);
    const orderBy = ORDER_BY[normalized.sort];
    if (normalized.availableOnly) {
      const items = await prisma.equipment.findMany({
        where,
        orderBy,
        take: AVAILABLE_ONLY_LIMIT,
        select: STATIC_SELECT,
      });
      entry = { items, total: items.length };
    } else {
      const [items, total] = await prisma.$transaction([
        prisma.equipment.findMany({
          where,
          orderBy,
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
          select: STATIC_SELECT,
        }),
        prisma.equipment.count({ where }),
      ]);
      entry = { items, total };
    }
    await cache.setJson(key, entry, cache.TTL.list);
  }

  // Merge the cached static page with live stock from the hash.
  const stock = await resolveStock(entry.items.map((item) => item.id));
  let items = entry.items.map((item) => ({ ...item, availableQuantity: stock.get(item.id) ?? 0 }));
  let total = entry.total;

  if (normalized.availableOnly) {
    items = items.filter((item) => item.availableQuantity > 0);
    total = items.length;
    items = items.slice((query.page - 1) * query.pageSize, query.page * query.pageSize);
  }

  return {
    items: items.map(toEquipmentDto),
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
    cacheStatus,
  };
}

export async function getEquipment(id, { canSeeInactive }) {
  let item = await cache.getJson(cache.KEYS.detail(id));
  const cacheStatus = item ? 'HIT' : 'MISS';
  if (!item) {
    item = await prisma.equipment.findUnique({ where: { id }, select: STATIC_SELECT });
    if (!item) throw ApiError.notFound('Equipment not found');
    await cache.setJson(cache.KEYS.detail(id), item, cache.TTL.detail);
  }
  if (!item.isActive && !canSeeInactive) throw ApiError.notFound('Equipment not found');

  const stock = await resolveStock([id]);
  return { item: toEquipmentDto({ ...item, availableQuantity: stock.get(id) ?? 0 }), cacheStatus };
}

export async function getAvailability(id) {
  const { item } = await getEquipment(id, { canSeeInactive: false });
  return {
    equipmentId: item.id,
    availableQuantity: item.availableQuantity,
    totalQuantity: item.totalQuantity,
  };
}

export async function getCategories() {
  const cached = await cache.getJson(cache.KEYS.categories);
  if (cached) return { categories: cached, cacheStatus: 'HIT' };
  const rows = await prisma.equipment.findMany({
    where: { isActive: true },
    distinct: ['category'],
    select: { category: true },
    orderBy: { category: 'asc' },
  });
  const categories = rows.map((r) => r.category);
  await cache.setJson(cache.KEYS.categories, categories, cache.TTL.categories);
  return { categories, cacheStatus: 'MISS' };
}

async function afterEquipmentChange(equipment, action) {
  await cache.invalidateCatalogue(equipment.id);
  await cache.setStock([[equipment.id, equipment.availableQuantity]]);
  realtime.equipmentChanged(equipment.id, action);
  realtime.availabilityChanged({
    equipmentId: equipment.id,
    availableQuantity: equipment.isActive ? equipment.availableQuantity : 0,
    totalQuantity: equipment.totalQuantity,
  });
}

export async function createEquipment(data, actor) {
  const equipment = await prisma.$transaction(async (tx) => {
    const created = await tx.equipment.create({
      data: { ...data, availableQuantity: data.totalQuantity },
    });
    await logActivity(tx, {
      actorId: actor.id,
      action: 'EQUIPMENT_CREATED',
      entity: 'Equipment',
      entityId: created.id,
      meta: { name: created.name, totalQuantity: created.totalQuantity },
    });
    return created;
  }, TX_OPTIONS);

  await afterEquipmentChange(equipment, 'created');
  return toEquipmentDto(equipment);
}

export async function updateEquipment(id, data, actor) {
  const equipment = await prisma.$transaction(async (tx) => {
    // Row lock so a concurrent loan cannot change availableQuantity between read and write.
    const [current] = await tx.$queryRaw`
      SELECT "totalQuantity", "availableQuantity", "isActive" FROM "Equipment" WHERE id = ${id} FOR UPDATE`;
    if (!current) throw ApiError.notFound('Equipment not found');

    const update = { ...data };
    if (data.totalQuantity !== undefined && data.totalQuantity !== current.totalQuantity) {
      const onLoan = current.totalQuantity - current.availableQuantity;
      if (data.totalQuantity < onLoan) {
        throw ApiError.conflict(
          'QUANTITY_BELOW_ON_LOAN',
          `Total quantity cannot be less than the ${onLoan} unit(s) currently on loan`,
          { onLoan, requestedTotal: data.totalQuantity },
        );
      }
      update.availableQuantity = data.totalQuantity - onLoan;
    }

    const updated = await tx.equipment.update({ where: { id }, data: update });
    await logActivity(tx, {
      actorId: actor.id,
      action: 'EQUIPMENT_UPDATED',
      entity: 'Equipment',
      entityId: id,
      meta: { name: updated.name, changes: Object.keys(data) },
    });
    return updated;
  }, TX_OPTIONS);

  await afterEquipmentChange(equipment, 'updated');
  return toEquipmentDto(equipment);
}

export async function deactivateEquipment(id, actor) {
  const equipment = await prisma.$transaction(async (tx) => {
    const [current] = await tx.$queryRaw`
      SELECT id, "isActive" FROM "Equipment" WHERE id = ${id} FOR UPDATE`;
    if (!current) throw ApiError.notFound('Equipment not found');

    const activeLoans = await tx.loan.count({
      where: { equipmentId: id, status: { in: ACTIVE_LOAN_STATUSES } },
    });
    if (activeLoans > 0) {
      throw ApiError.conflict(
        'HAS_ACTIVE_LOANS',
        `Cannot deactivate: ${activeLoans} loan(s) are still pending or confirmed`,
        { activeLoans },
      );
    }

    const updated = await tx.equipment.update({ where: { id }, data: { isActive: false } });
    if (current.isActive) {
      await logActivity(tx, {
        actorId: actor.id,
        action: 'EQUIPMENT_DEACTIVATED',
        entity: 'Equipment',
        entityId: id,
        meta: { name: updated.name },
      });
    }
    return updated;
  }, TX_OPTIONS);

  await afterEquipmentChange(equipment, 'deleted');
}
