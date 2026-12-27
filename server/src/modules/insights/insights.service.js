// Staff insights: one round of MongoDB aggregation pipelines over loans, items and the waitlist.
import { Equipment, Loan, WaitlistEntry } from '../../models/index.js';
import { realtime } from '../../realtime/socket.js';
import { ApiError } from '../../utils/ApiError.js';
import { isObjectId } from '../../utils/ids.js';
import { daysOverdue, isOverdue, toLoanDto } from '../../utils/serializers.js';
import { logActivity } from '../activity/activity.service.js';

const DAY_MS = 86_400_000;
export const INSIGHT_WEEKS = 8;
const TOP_LIMIT = 5;
const OVERDUE_LIMIT = 20;

const POPULATE = [
  { path: 'user', select: 'name email' },
  { path: 'equipment', select: 'name category imageUrl location' },
];

// Monday 00:00 UTC of the week holding `date`, the same bucket $dateTrunc gives.
export function weekStart(date) {
  const d = new Date(date);
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d;
}

const lookupItem = [
  {
    $lookup: {
      from: Equipment.collection.collectionName,
      localField: '_id',
      foreignField: '_id',
      as: 'item',
    },
  },
  { $unwind: '$item' },
];

export async function getInsights(now = new Date()) {
  const firstWeek = new Date(weekStart(now).getTime() - (INSIGHT_WEEKS - 1) * 7 * DAY_MS);

  const [byStatus, overdueCount, overdueLoans, topItems, categories, weekly, waitlist] =
    await Promise.all([
      Loan.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Loan.countDocuments({ status: 'CONFIRMED', endDate: { $lt: now } }),
      Loan.find({ status: 'CONFIRMED', endDate: { $lt: now } })
        .sort({ endDate: 1, _id: 1 })
        .limit(OVERDUE_LIMIT)
        .populate(POPULATE)
        .lean(),
      // Most requested items; cancelled requests did not take units, so they do not count.
      Loan.aggregate([
        { $match: { status: { $ne: 'CANCELLED' } } },
        { $group: { _id: '$equipment', loans: { $sum: 1 }, units: { $sum: '$quantity' } } },
        { $sort: { loans: -1, units: -1, _id: 1 } },
        { $limit: TOP_LIMIT },
        ...lookupItem,
        {
          $project: {
            _id: 0,
            id: { $toString: '$_id' },
            name: '$item.name',
            category: '$item.category',
            loans: 1,
            units: 1,
          },
        },
      ]),
      Equipment.aggregate([
        { $match: { isActive: true } },
        {
          $group: {
            _id: '$category',
            items: { $sum: 1 },
            total: { $sum: '$totalQuantity' },
            available: { $sum: '$availableQuantity' },
          },
        },
        {
          $project: {
            _id: 0,
            category: '$_id',
            items: 1,
            total: 1,
            onLoan: { $subtract: ['$total', '$available'] },
          },
        },
        { $sort: { onLoan: -1, category: 1 } },
      ]),
      Loan.aggregate([
        { $match: { createdAt: { $gte: firstWeek } } },
        {
          $group: {
            _id: { $dateTrunc: { date: '$createdAt', unit: 'week', startOfWeek: 'monday' } },
            requests: { $sum: 1 },
            units: { $sum: '$quantity' },
          },
        },
      ]),
      WaitlistEntry.aggregate([
        { $group: { _id: '$equipment', waiting: { $sum: 1 }, units: { $sum: '$quantity' } } },
        { $sort: { waiting: -1, units: -1, _id: 1 } },
        { $limit: TOP_LIMIT },
        ...lookupItem,
        { $match: { 'item.isActive': true } },
        { $project: { _id: 0, id: { $toString: '$_id' }, name: '$item.name', waiting: 1, units: 1 } },
      ]),
    ]);

  const count = (status) => byStatus.find((g) => g._id === status)?.count ?? 0;
  const total = categories.reduce((sum, c) => sum + c.total, 0);
  const onLoan = categories.reduce((sum, c) => sum + c.onLoan, 0);

  // Every week is listed, including weeks with no requests.
  const byWeek = new Map(weekly.map((w) => [new Date(w._id).getTime(), w]));
  const weeks = Array.from({ length: INSIGHT_WEEKS }, (_, i) => {
    const start = new Date(firstWeek.getTime() + i * 7 * DAY_MS);
    const row = byWeek.get(start.getTime());
    return { weekStart: start.toISOString(), requests: row?.requests ?? 0, units: row?.units ?? 0 };
  });

  return {
    generatedAt: now.toISOString(),
    totals: {
      pending: count('PENDING'),
      confirmed: count('CONFIRMED'),
      completed: count('COMPLETED'),
      cancelled: count('CANCELLED'),
      overdue: overdueCount,
    },
    utilization: { onLoan, total, ratio: total ? Math.round((onLoan / total) * 1000) / 1000 : 0 },
    categories: categories.map((c) => ({
      ...c,
      ratio: c.total ? Math.round((c.onLoan / c.total) * 1000) / 1000 : 0,
    })),
    topItems,
    weekly: weeks,
    overdue: overdueLoans.map((l) => ({ ...toLoanDto(l), daysOverdue: daysOverdue(l, now.getTime()) })),
    waitlist,
  };
}

// Staff nudge a student about an overdue loan: a live notice to the student and an audit line.
export async function remindOverdue(loanId, staff) {
  const loan = isObjectId(loanId) ? await Loan.findById(loanId).populate(POPULATE).lean() : null;
  if (!loan) throw ApiError.notFound('Loan not found');
  const now = Date.now();
  if (!isOverdue(loan, now)) {
    throw ApiError.conflict('NOT_OVERDUE', 'Only a confirmed loan past its end date can be reminded', {
      status: loan.status.toLowerCase(),
      endDate: loan.endDate,
    });
  }
  const days = daysOverdue(loan, now);
  realtime.loanReminder(String(loan.user._id), {
    loanId: String(loan._id),
    equipmentName: loan.equipment.name,
    endDate: loan.endDate,
    daysOverdue: days,
  });
  await logActivity({
    actorId: staff.id,
    action: 'LOAN_REMINDER_SENT',
    entity: 'Loan',
    entityId: loan._id,
    meta: { equipmentName: loan.equipment.name, studentName: loan.user.name, daysOverdue: days },
  });
  return { loanId: String(loan._id), daysOverdue: days, remindedAt: new Date(now).toISOString() };
}
