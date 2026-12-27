import { Equipment, WaitlistEntry } from '../../models/index.js';
import { realtime } from '../../realtime/socket.js';
import { ApiError } from '../../utils/ApiError.js';
import { isObjectId } from '../../utils/ids.js';
import { logger } from '../../utils/logger.js';
import { toWaitlistDto } from '../../utils/serializers.js';
import { logActivity } from '../activity/activity.service.js';

const EQUIPMENT_FIELDS = 'name category availableQuantity totalQuantity isActive';
const QUEUE_ORDER = { createdAt: 1, _id: 1 };
// A notice keeps the student's claim on the units for a day; after that the next in line may be told.
export const NOTICE_HOLD_MS = 24 * 60 * 60 * 1000;

const itemNotFound = () => ApiError.notFound('Equipment not found');

// 1 + the number of entries for the same item that joined earlier.
async function positionOf(entry) {
  const ahead = await WaitlistEntry.countDocuments({
    equipment: entry.equipment._id ?? entry.equipment,
    $or: [
      { createdAt: { $lt: entry.createdAt } },
      { createdAt: entry.createdAt, _id: { $lt: entry._id } },
    ],
  });
  return ahead + 1;
}

// Join (or change the quantity of) the queue for an item that cannot give the units now.
// Returns { entry, created } so the route can answer 201 or 200.
export async function joinWaitlist(equipmentId, quantity, user) {
  if (!isObjectId(equipmentId)) throw itemNotFound();
  const item = await Equipment.findOne({ _id: equipmentId, isActive: true }, EQUIPMENT_FIELDS).lean();
  if (!item) throw itemNotFound();
  if (quantity > item.totalQuantity) {
    throw ApiError.conflict(
      'MORE_THAN_TOTAL',
      `Only ${item.totalQuantity} unit(s) of this item exist`,
      { totalQuantity: item.totalQuantity, requestedQuantity: quantity },
    );
  }
  if (item.availableQuantity >= quantity) {
    throw ApiError.conflict(
      'UNITS_AVAILABLE',
      'Enough units are free now: request the loan instead',
      { availableQuantity: item.availableQuantity, requestedQuantity: quantity },
    );
  }

  const result = await WaitlistEntry.findOneAndUpdate(
    { user: user.id, equipment: equipmentId },
    { $set: { quantity, notifiedAt: null } },
    { upsert: true, returnDocument: 'after', includeResultMetadata: true, lean: true },
  );
  const created = !result.lastErrorObject?.updatedExisting;
  const entry = { ...result.value, equipment: { ...item, _id: item._id } };

  if (created) {
    await logActivity({
      actorId: user.id,
      action: 'WAITLIST_JOINED',
      entity: 'Equipment',
      entityId: equipmentId,
      meta: { equipmentId, equipmentName: item.name, quantity },
    });
  }
  return { entry: toWaitlistDto(entry, await positionOf(entry)), created };
}

export async function listMyWaitlist(userId) {
  const entries = await WaitlistEntry.find({ user: userId })
    .sort(QUEUE_ORDER)
    .populate('equipment', EQUIPMENT_FIELDS)
    .lean();
  // An item that staff removed has no queue any more.
  const live = entries.filter((e) => e.equipment?.isActive);
  return Promise.all(live.map(async (e) => toWaitlistDto(e, await positionOf(e))));
}

export async function leaveWaitlist(equipmentId, userId) {
  if (!isObjectId(equipmentId)) throw itemNotFound();
  const { deletedCount } = await WaitlistEntry.deleteOne({ user: userId, equipment: equipmentId });
  if (!deletedCount) throw ApiError.notFound('You are not on the waitlist for this item');
}

// The student got a loan for the item, so they no longer wait for it.
export const removeEntry = (userId, equipmentId) =>
  WaitlistEntry.deleteOne({ user: userId, equipment: equipmentId });

// Called after units come back (a loan returned or cancelled, or staff added units).
// A notice is not a reservation: the units stay free for anyone, and the student is told to
// request them now. Strict first-come order: walk the queue from the front, setting aside units for each entry
// (already notified entries keep theirs), and stop at the first entry that does not fit, so a
// small request never jumps ahead of a bigger one that joined earlier. Each entry is marked
// with a conditional update, so two releases at the same moment notify a student once.
export async function notifyWaiters(equipmentId, availableQuantity, equipmentName) {
  try {
    const queue = await WaitlistEntry.find({ equipment: equipmentId }).sort(QUEUE_ORDER).lean();
    let left = availableQuantity;
    const notified = [];
    const holdSince = Date.now() - NOTICE_HOLD_MS;
    for (const entry of queue) {
      if (entry.notifiedAt && entry.notifiedAt.getTime() < holdSince) continue;
      if (entry.quantity > left) break;
      left -= entry.quantity;
      if (entry.notifiedAt) continue;
      const marked = await WaitlistEntry.findOneAndUpdate(
        { _id: entry._id, notifiedAt: null },
        { $set: { notifiedAt: new Date() } },
      ).lean();
      if (!marked) continue;
      realtime.waitlistAvailable(String(entry.user), {
        equipmentId: String(equipmentId),
        equipmentName,
        quantity: entry.quantity,
        availableQuantity,
      });
      notified.push(String(entry.user));
    }
    return notified;
  } catch (err) {
    // A failed notification must not fail the return or cancel that freed the units.
    logger.warn({ err, equipmentId }, 'waitlist notification failed');
    return [];
  }
}
