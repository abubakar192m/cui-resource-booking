import { Loan, User } from '../../models/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { containsText, isObjectId } from '../../utils/ids.js';
import { toUserDto } from '../../utils/serializers.js';
import { logActivity } from '../activity/activity.service.js';

const ROLE_ORDER = { ADMIN: 0, STAFF: 1, STUDENT: 2 };

export async function listUsers({ search, role }) {
  const filter = {
    ...(role && { role }),
    ...(search && { $or: [{ name: containsText(search) }, { email: containsText(search) }] }),
  };
  const users = await User.find(filter).lean();
  const counts = await Loan.aggregate([
    { $match: { user: { $in: users.map((u) => u._id) } } },
    { $group: { _id: '$user', count: { $sum: 1 } } },
  ]);
  const loanCount = new Map(counts.map((c) => [String(c._id), c.count]));
  return users
    .sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.name.localeCompare(b.name))
    .map((u) => ({ ...toUserDto(u), loanCount: loanCount.get(String(u._id)) ?? 0 }));
}

export async function changeRole(userId, role, actor) {
  if (userId === actor.id) {
    throw new ApiError(400, 'CANNOT_CHANGE_OWN_ROLE', 'You cannot change your own role');
  }
  const before = isObjectId(userId)
    ? await User.findByIdAndUpdate(userId, { $set: { role } }).lean()
    : null;
  if (!before) throw ApiError.notFound('User not found');
  await logActivity({
    actorId: actor.id,
    action: 'USER_ROLE_CHANGED',
    entity: 'User',
    entityId: userId,
    meta: { name: before.name, from: before.role, to: role },
  });
  return toUserDto({ ...before, role });
}
