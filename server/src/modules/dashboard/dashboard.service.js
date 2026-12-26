import mongoose from 'mongoose';
import { ActivityLog, Equipment, Loan } from '../../models/index.js';
import { toActivityDto, toLoanDto } from '../../utils/serializers.js';

const LOW_STOCK_RATIO = 0.2;

async function studentStats(userId) {
  const [grouped, availableEquipment, recentLoans] = await Promise.all([
    Loan.aggregate([
      { $match: { user: new mongoose.Types.ObjectId(userId) } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Equipment.countDocuments({ isActive: true, availableQuantity: { $gt: 0 } }),
    Loan.find({ user: userId })
      .sort({ createdAt: -1, _id: -1 })
      .limit(5)
      .populate('equipment', 'name category imageUrl')
      .lean(),
  ]);
  const count = (status) => grouped.find((g) => g._id === status)?.count ?? 0;
  return {
    role: 'student',
    activeLoans: count('CONFIRMED'),
    pendingLoans: count('PENDING'),
    completedLoans: count('COMPLETED'),
    availableEquipment,
    recentLoans: recentLoans.map(toLoanDto),
  };
}

async function staffStats(role) {
  const [pendingApprovals, activeLoans, totalEquipment, lowStockItems, items, activity] =
    await Promise.all([
      Loan.countDocuments({ status: 'PENDING' }),
      Loan.countDocuments({ status: 'CONFIRMED' }),
      Equipment.countDocuments({ isActive: true }),
      Equipment.countDocuments({
        isActive: true,
        $expr: { $lte: ['$availableQuantity', { $multiply: ['$totalQuantity', LOW_STOCK_RATIO] }] },
      }),
      Equipment.find({ isActive: true }, 'name totalQuantity availableQuantity').lean(),
      ActivityLog.find()
        .sort({ createdAt: -1, _id: -1 })
        .limit(10)
        .populate('actor', 'name role')
        .lean(),
    ]);

  const availability = items
    .map((i) => ({
      id: String(i._id),
      name: i.name,
      available: i.availableQuantity,
      onLoan: i.totalQuantity - i.availableQuantity,
      total: i.totalQuantity,
    }))
    .sort((a, b) => b.onLoan - a.onLoan || b.total - a.total)
    .slice(0, 8);

  return {
    role: role.toLowerCase(),
    pendingApprovals,
    activeLoans,
    lowStockItems,
    totalEquipment,
    availability,
    recentActivity: activity.map(toActivityDto),
  };
}

export const getStats = (user) =>
  user.role === 'STUDENT' ? studentStats(user.id) : staffStats(user.role);
