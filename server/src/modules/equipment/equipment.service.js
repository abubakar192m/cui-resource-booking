import { Equipment, Loan } from '../../models/index.js';
import { realtime } from '../../realtime/socket.js';
import { ApiError } from '../../utils/ApiError.js';
import { containsText, escapeRegex, isObjectId } from '../../utils/ids.js';
import { toEquipmentDto } from '../../utils/serializers.js';
import { logActivity } from '../activity/activity.service.js';
import { notifyWaiters } from '../waitlist/waitlist.service.js';
import * as cache from './equipment.cache.js';

// Everything except availableQuantity, which changes with every loan and lives in the stock hash.
const STATIC_FIELDS = '-availableQuantity';

const ORDER_BY = {
  name: { name: 1, _id: 1 },
  '-name': { name: -1, _id: 1 },
  category: { category: 1, name: 1, _id: 1 },
  newest: { createdAt: -1, _id: -1 },
};
// Sort names case-insensitively, the way a person reads a list.
const COLLATION = { locale: 'en', strength: 2 };

const AVAILABLE_ONLY_LIMIT = 500;

const ACTIVE_LOAN_STATUSES = ['PENDING', 'CONFIRMED'];

const notFound = () => ApiError.notFound('Equipment not found');

function buildFilter({ search, category, includeInactive }) {
  const filter = {};
  if (!includeInactive) filter.isActive = true;
  if (category) filter.category = new RegExp(`^${escapeRegex(category)}$`, 'i');
  if (search) {
    const pattern = containsText(search);
    filter.$or = ['name', 'description', 'category', 'location'].map((field) => ({
      [field]: pattern,
    }));
  }
  return filter;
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
    const rows = await Equipment.find({ _id: { $in: missing } }, 'availableQuantity').lean();
    for (const row of rows) stock.set(String(row._id), row.availableQuantity);
    await cache.setStock(rows.map((r) => [String(r._id), r.availableQuantity]));
  }
  return stock;
}

// Cached entries are JSON, so ids come back as strings either way.
const plain = (doc) => ({ ...doc, _id: String(doc._id) });

export async function listEquipment(query, { canSeeInactive }) {
  const includeInactive = Boolean(canSeeInactive && query.includeInactive);
  const normalized = normalizeListQuery(query, includeInactive);
  const key = cache.listKey(normalized);

  let entry = await cache.getJson(key);
  const cacheStatus = entry ? 'HIT' : 'MISS';

  if (!entry) {
    const filter = buildFilter(normalized);
    const sort = ORDER_BY[normalized.sort];
    if (normalized.availableOnly) {
      const items = await Equipment.find(filter, STATIC_FIELDS)
        .sort(sort)
        .collation(COLLATION)
        .limit(AVAILABLE_ONLY_LIMIT)
        .lean();
      entry = { items: items.map(plain), total: items.length };
    } else {
      const [items, total] = await Promise.all([
        Equipment.find(filter, STATIC_FIELDS)
          .sort(sort)
          .collation(COLLATION)
          .skip((query.page - 1) * query.pageSize)
          .limit(query.pageSize)
          .lean(),
        Equipment.countDocuments(filter),
      ]);
      entry = { items: items.map(plain), total };
    }
    await cache.setJson(key, entry, cache.TTL.list);
  }

  // Merge the cached static page with live stock from the hash.
  const stock = await resolveStock(entry.items.map((item) => item._id));
  let items = entry.items.map((item) => ({ ...item, availableQuantity: stock.get(item._id) ?? 0 }));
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
  if (!isObjectId(id)) throw notFound();
  let item = await cache.getJson(cache.KEYS.detail(id));
  const cacheStatus = item ? 'HIT' : 'MISS';
  if (!item) {
    const doc = await Equipment.findById(id, STATIC_FIELDS).lean();
    if (!doc) throw notFound();
    item = plain(doc);
    await cache.setJson(cache.KEYS.detail(id), item, cache.TTL.detail);
  }
  if (!item.isActive && !canSeeInactive) throw notFound();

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
  const categories = (await Equipment.distinct('category', { isActive: true })).sort((a, b) =>
    a.localeCompare(b),
  );
  await cache.setJson(cache.KEYS.categories, categories, cache.TTL.categories);
  return { categories, cacheStatus: 'MISS' };
}

async function afterEquipmentChange(equipment, action) {
  const id = String(equipment._id);
  await cache.invalidateCatalogue(id);
  await cache.setStock([[id, equipment.availableQuantity]]);
  realtime.equipmentChanged(id, action);
  realtime.availabilityChanged({
    equipmentId: id,
    availableQuantity: equipment.isActive ? equipment.availableQuantity : 0,
    totalQuantity: equipment.totalQuantity,
  });
  // Staff may have added units that someone is waiting for.
  if (equipment.isActive && equipment.availableQuantity > 0) {
    await notifyWaiters(id, equipment.availableQuantity, equipment.name);
  }
}

export async function createEquipment(data, actor) {
  const equipment = (
    await Equipment.create({ ...data, availableQuantity: data.totalQuantity })
  ).toObject();
  await logActivity({
    actorId: actor.id,
    action: 'EQUIPMENT_CREATED',
    entity: 'Equipment',
    entityId: equipment._id,
    meta: { name: equipment.name, totalQuantity: equipment.totalQuantity },
  });
  await afterEquipmentChange(equipment, 'created');
  return toEquipmentDto(equipment);
}

// A new total keeps the units on loan: available = newTotal - (total - available).
// The filter and the update run as one atomic step, so a loan taken at the same moment
// is either counted or refused, never lost.
async function updateWithNewTotal(id, newTotal, fields) {
  const onLoan = { $subtract: ['$totalQuantity', '$availableQuantity'] };
  const set = { totalQuantity: newTotal, availableQuantity: { $subtract: [newTotal, onLoan] } };
  for (const [key, value] of Object.entries(fields)) set[key] = { $literal: value };
  return Equipment.findOneAndUpdate(
    { _id: id, $expr: { $gte: [newTotal, onLoan] } },
    [{ $set: { ...set, updatedAt: '$$NOW' } }],
    { returnDocument: 'after', updatePipeline: true },
  ).lean();
}

export async function updateEquipment(id, data, actor) {
  if (!isObjectId(id)) throw notFound();
  const { totalQuantity, ...fields } = data;

  let equipment;
  if (totalQuantity === undefined) {
    equipment = await Equipment.findByIdAndUpdate(
      id,
      { $set: fields },
      { returnDocument: 'after' },
    ).lean();
    if (!equipment) throw notFound();
  } else {
    equipment = await updateWithNewTotal(id, totalQuantity, fields);
    if (!equipment) {
      const current = await Equipment.findById(id).lean();
      if (!current) throw notFound();
      const onLoan = current.totalQuantity - current.availableQuantity;
      throw ApiError.conflict(
        'QUANTITY_BELOW_ON_LOAN',
        `Total quantity cannot be less than the ${onLoan} unit(s) currently on loan`,
        { onLoan, requestedTotal: totalQuantity },
      );
    }
  }

  await logActivity({
    actorId: actor.id,
    action: 'EQUIPMENT_UPDATED',
    entity: 'Equipment',
    entityId: id,
    meta: { name: equipment.name, changes: Object.keys(data) },
  });
  await afterEquipmentChange(equipment, 'updated');
  return toEquipmentDto(equipment);
}

// Soft delete. The item is hidden first, so no new loan can start (loans need isActive);
// then active loans are counted, and the item is restored if any are still open.
export async function deactivateEquipment(id, actor) {
  if (!isObjectId(id)) throw notFound();
  const before = await Equipment.findByIdAndUpdate(id, { $set: { isActive: false } }).lean();
  if (!before) throw notFound();

  const activeLoans = await Loan.countDocuments({
    equipment: id,
    status: { $in: ACTIVE_LOAN_STATUSES },
  });
  if (activeLoans > 0) {
    if (before.isActive) await Equipment.updateOne({ _id: id }, { $set: { isActive: true } });
    throw ApiError.conflict(
      'HAS_ACTIVE_LOANS',
      `Cannot deactivate: ${activeLoans} loan(s) are still pending or confirmed`,
      { activeLoans },
    );
  }

  if (before.isActive) {
    await logActivity({
      actorId: actor.id,
      action: 'EQUIPMENT_DEACTIVATED',
      entity: 'Equipment',
      entityId: id,
      meta: { name: before.name },
    });
  }
  await afterEquipmentChange({ ...before, isActive: false }, 'deleted');
}
