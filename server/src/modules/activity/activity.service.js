import { ActivityLog } from '../../models/index.js';
import { logger } from '../../utils/logger.js';
import { toActivityDto } from '../../utils/serializers.js';

// The audit trail is written after the change it describes. A failure here is logged
// but does not undo or fail the change itself.
export async function logActivity({ actorId, action, entity, entityId, meta }) {
  try {
    await ActivityLog.create({ actor: actorId, action, entity, entityId: String(entityId), meta });
  } catch (err) {
    logger.warn({ err, action, entityId }, 'activity log write failed');
  }
}

export async function listActivity({ page, pageSize }) {
  const [items, total] = await Promise.all([
    ActivityLog.find()
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .populate('actor', 'name role')
      .lean(),
    ActivityLog.countDocuments(),
  ]);
  return { items: items.map(toActivityDto), meta: { page, pageSize, total } };
}
