import { prisma } from '../../config/prisma.js';
import { toActivityDto } from '../../utils/serializers.js';

export function logActivity(tx, { actorId, action, entity, entityId, meta }) {
  return tx.activityLog.create({ data: { actorId, action, entity, entityId, meta } });
}

export async function listActivity({ page, pageSize }) {
  const [items, total] = await prisma.$transaction([
    prisma.activityLog.findMany({
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { actor: { select: { id: true, name: true, role: true } } },
    }),
    prisma.activityLog.count(),
  ]);
  return { items: items.map(toActivityDto), meta: { page, pageSize, total } };
}
