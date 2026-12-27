import { loanRequests } from '../../metrics.js';
import { Equipment, Loan, User } from '../../models/index.js';
import { realtime } from '../../realtime/socket.js';
import { ApiError } from '../../utils/ApiError.js';
import { containsText, isObjectId } from '../../utils/ids.js';
import { logger } from '../../utils/logger.js';
import { toLoanDto } from '../../utils/serializers.js';
import { logActivity } from '../activity/activity.service.js';
import * as stockCache from '../equipment/equipment.cache.js';
import * as waitlist from '../waitlist/waitlist.service.js';
import { canTransition, RELEASING_STATUSES } from './loan.stateMachine.js';

const POPULATE = [
  { path: 'user', select: 'name email' },
  { path: 'equipment', select: 'name category imageUrl location' },
];

const ACTION_BY_STATUS = {
  CONFIRMED: 'LOAN_CONFIRMED',
  COMPLETED: 'LOAN_COMPLETED',
  CANCELLED: 'LOAN_CANCELLED',
};

const notFound = () => ApiError.notFound('Loan not found');

const changeStock = (equipmentId, delta) =>
  Equipment.findOneAndUpdate(
    { _id: equipmentId },
    { $inc: { availableQuantity: delta } },
    { returnDocument: 'after', projection: { availableQuantity: 1, totalQuantity: 1 } },
  ).lean();

export async function createLoan(equipmentId, { quantity, startDate, endDate, purpose }, user) {
  if (!isObjectId(equipmentId)) throw ApiError.notFound('Equipment not found');

  // One atomic step checks and takes the units. Two students racing for the last unit
  // cannot both match `availableQuantity >= quantity`.
  const stock = await Equipment.findOneAndUpdate(
    { _id: equipmentId, isActive: true, availableQuantity: { $gte: quantity } },
    { $inc: { availableQuantity: -quantity } },
    { returnDocument: 'after', projection: { availableQuantity: 1, totalQuantity: 1, name: 1 } },
  ).lean();

  if (!stock) {
    const eq = await Equipment.findById(equipmentId, 'isActive availableQuantity').lean();
    if (!eq || !eq.isActive) throw ApiError.notFound('Equipment not found');
    loanRequests.inc({ outcome: 'not_enough_units' });
    throw ApiError.conflict('NOT_ENOUGH_UNITS', 'Not enough units left', {
      availableQuantity: eq.availableQuantity,
      requestedQuantity: quantity,
    });
  }

  let loan;
  try {
    loan = await Loan.create({
      user: user.id,
      equipment: equipmentId,
      quantity,
      startDate,
      endDate,
      purpose,
    });
  } catch (err) {
    // The units were taken but no loan exists: give them back before failing.
    await changeStock(equipmentId, quantity).catch((undoErr) =>
      logger.error(
        { err: undoErr, equipmentId, quantity },
        'could not return units after failed loan',
      ),
    );
    throw err;
  }

  loanRequests.inc({ outcome: 'created' });
  // The student has the units now, so their place in the queue for this item is given up.
  await waitlist.removeEntry(user.id, equipmentId).catch((err) =>
    logger.warn({ err, equipmentId }, 'could not remove waitlist entry'),
  );
  await loan.populate(POPULATE);
  const dto = toLoanDto(loan.toObject());
  await logActivity({
    actorId: user.id,
    action: 'LOAN_CREATED',
    entity: 'Loan',
    entityId: loan._id,
    meta: { equipmentId, equipmentName: stock.name, quantity },
  });
  await stockCache.adjustStock(equipmentId, -quantity);
  realtime.availabilityChanged({
    equipmentId,
    availableQuantity: stock.availableQuantity,
    totalQuantity: stock.totalQuantity,
  });
  realtime.loanCreated(user.id, dto);
  return dto;
}

// The status update filters on the status it read, so of two parallel cancels only one
// matches, and units are given back exactly once.
export async function transitionLoan(loanId, nextStatus, user) {
  if (!isObjectId(loanId)) throw notFound();
  const current = await Loan.findById(loanId).populate(POPULATE).lean();
  // Students get 404 (not 403) for other students' loans so existence is not leaked.
  if (!current || (user.role === 'STUDENT' && String(current.user._id) !== user.id)) {
    throw notFound();
  }

  const invalid = () =>
    ApiError.conflict(
      'INVALID_TRANSITION',
      `Cannot change a ${current.status.toLowerCase()} loan to ${nextStatus.toLowerCase()}`,
      { from: current.status.toLowerCase(), to: nextStatus.toLowerCase() },
    );
  if (!canTransition(current.status, nextStatus)) throw invalid();

  const updated = await Loan.findOneAndUpdate(
    { _id: loanId, status: current.status },
    { $set: { status: nextStatus } },
    { returnDocument: 'after' },
  ).lean();
  if (!updated) throw invalid();

  const equipmentId = String(current.equipment._id);
  let stock = null;
  if (RELEASING_STATUSES.includes(nextStatus)) {
    stock = await changeStock(equipmentId, current.quantity);
  }

  await logActivity({
    actorId: user.id,
    action: ACTION_BY_STATUS[nextStatus],
    entity: 'Loan',
    entityId: loanId,
    meta: {
      equipmentId,
      equipmentName: current.equipment.name,
      quantity: current.quantity,
      studentName: current.user.name,
      from: current.status,
      to: nextStatus,
    },
  });

  if (stock) {
    await stockCache.adjustStock(equipmentId, current.quantity);
    realtime.availabilityChanged({
      equipmentId,
      availableQuantity: stock.availableQuantity,
      totalQuantity: stock.totalQuantity,
    });
    await waitlist.notifyWaiters(equipmentId, stock.availableQuantity, current.equipment.name);
  }
  realtime.loanUpdated(String(current.user._id), {
    loanId,
    status: nextStatus.toLowerCase(),
    equipmentId,
    equipmentName: current.equipment.name,
    quantity: current.quantity,
  });
  return toLoanDto({ ...current, status: nextStatus, updatedAt: updated.updatedAt });
}

export async function getLoan(loanId, user) {
  const loan = isObjectId(loanId) ? await Loan.findById(loanId).populate(POPULATE).lean() : null;
  if (!loan || (user.role === 'STUDENT' && String(loan.user._id) !== user.id)) throw notFound();
  return toLoanDto(loan);
}

export async function listMyLoans(userId, { status }) {
  const loans = await Loan.find({ user: userId, ...(status && { status }) })
    .sort({ createdAt: -1, _id: -1 })
    .populate(POPULATE)
    .lean();
  return loans.map(toLoanDto);
}

async function searchFilter(search) {
  const pattern = containsText(search);
  const [users, equipment] = await Promise.all([
    User.find({ $or: [{ name: pattern }, { email: pattern }] }, '_id').lean(),
    Equipment.find({ name: pattern }, '_id').lean(),
  ]);
  return {
    $or: [
      { user: { $in: users.map((u) => u._id) } },
      { equipment: { $in: equipment.map((e) => e._id) } },
    ],
  };
}

export async function listLoans({ status, search, page, pageSize }) {
  const filter = { ...(status && { status }), ...(search && (await searchFilter(search))) };
  const [loans, total] = await Promise.all([
    Loan.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .populate(POPULATE)
      .lean(),
    Loan.countDocuments(filter),
  ]);
  return {
    items: loans.map(toLoanDto),
    meta: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  };
}

export async function listLoansForEquipment(equipmentId, { status }) {
  if (!isObjectId(equipmentId) || !(await Equipment.exists({ _id: equipmentId }))) {
    throw ApiError.notFound('Equipment not found');
  }
  const loans = await Loan.find({ equipment: equipmentId, ...(status && { status }) })
    .sort({ createdAt: -1, _id: -1 })
    .populate(POPULATE)
    .lean();
  return loans.map(toLoanDto);
}
