import { prisma, TX_OPTIONS } from '../../config/prisma.js';
import { ApiError } from '../../utils/ApiError.js';
import { toUserDto } from '../../utils/serializers.js';
import { logActivity } from '../activity/activity.service.js';

export async function listUsers({ search, role }) {
  const users = await prisma.user.findMany({
    where: {
      ...(role && { role }),
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
        ],
      }),
    },
    orderBy: [{ role: 'desc' }, { name: 'asc' }],
    include: { _count: { select: { loans: true } } },
  });
  return users.map((u) => ({ ...toUserDto(u), loanCount: u._count.loans }));
}

export async function changeRole(userId, role, actor) {
  if (userId === actor.id) {
    throw new ApiError(400, 'CANNOT_CHANGE_OWN_ROLE', 'You cannot change your own role');
  }
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: userId } });
    if (!user) throw ApiError.notFound('User not found');
    const updated = await tx.user.update({ where: { id: userId }, data: { role } });
    await logActivity(tx, {
      actorId: actor.id,
      action: 'USER_ROLE_CHANGED',
      entity: 'User',
      entityId: userId,
      meta: { name: user.name, from: user.role, to: role },
    });
    return toUserDto(updated);
  }, TX_OPTIONS);
}
