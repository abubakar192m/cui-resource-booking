import { prisma } from '../../config/prisma.js';
import { toActivityDto, toLoanDto } from '../../utils/serializers.js';

const LOW_STOCK_RATIO = 0.2;

async function studentStats(userId) {
  const [grouped, availableEquipment, recentLoans] = await Promise.all([
    prisma.loan.groupBy({ by: ['status'], where: { userId }, _count: { _all: true } }),
    prisma.equipment.count({ where: { isActive: true, availableQuantity: { gt: 0 } } }),
    prisma.loan.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 5,
      include: { equipment: { select: { id: true, name: true, category: true, imageUrl: true } } },
    }),
  ]);
  const count = (status) => grouped.find((g) => g.status === status)?._count._all ?? 0;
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
  const [pendingApprovals, activeLoans, totalEquipment, lowStock, items, activity] =
    await Promise.all([
      prisma.loan.count({ where: { status: 'PENDING' } }),
      prisma.loan.count({ where: { status: 'CONFIRMED' } }),
      prisma.equipment.count({ where: { isActive: true } }),
      prisma.$queryRaw`
        SELECT COUNT(*)::int AS count FROM "Equipment"
        WHERE "isActive" = true AND "availableQuantity" <= "totalQuantity" * ${LOW_STOCK_RATIO}`,
      prisma.equipment.findMany({
        where: { isActive: true },
        select: { id: true, name: true, totalQuantity: true, availableQuantity: true },
      }),
      prisma.activityLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: { actor: { select: { id: true, name: true, role: true } } },
      }),
    ]);

  const availability = items
    .map((i) => ({
      id: i.id,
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
    lowStockItems: lowStock[0]?.count ?? 0,
    totalEquipment,
    availability,
    recentActivity: activity.map(toActivityDto),
  };
}

export const getStats = (user) =>
  user.role === 'STUDENT' ? studentStats(user.id) : staffStats(user.role);
