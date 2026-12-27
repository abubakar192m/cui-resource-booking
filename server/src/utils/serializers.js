const lower = (value) => (value ? String(value).toLowerCase() : value);

// A reference is either an ObjectId or, after populate(), the referenced document.
const refId = (ref) => (ref && ref._id ? String(ref._id) : ref ? String(ref) : null);
const isPopulated = (ref) => Boolean(ref && ref._id && ref.name !== undefined);

export function toUserDto(user) {
  if (!user) return null;
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    username: user.username ?? null,
    role: lower(user.role),
    ...(user.createdAt && { createdAt: user.createdAt }),
  };
}

export function toEquipmentDto(eq) {
  return {
    id: String(eq._id),
    name: eq.name,
    description: eq.description ?? null,
    category: eq.category,
    location: eq.location ?? null,
    imageUrl: eq.imageUrl ?? null,
    totalQuantity: eq.totalQuantity,
    availableQuantity: eq.availableQuantity,
    isActive: eq.isActive,
    createdAt: eq.createdAt,
    updatedAt: eq.updatedAt,
  };
}

const DAY_MS = 86_400_000;

// A confirmed loan whose end date has passed: the units should have come back.
export const isOverdue = (loan, now = Date.now()) =>
  loan.status === 'CONFIRMED' && new Date(loan.endDate).getTime() < now;

export const daysOverdue = (loan, now = Date.now()) =>
  isOverdue(loan, now) ? Math.ceil((now - new Date(loan.endDate).getTime()) / DAY_MS) : 0;

export function toLoanDto(loan) {
  return {
    id: String(loan._id),
    userId: refId(loan.user),
    equipmentId: refId(loan.equipment),
    quantity: loan.quantity,
    status: lower(loan.status),
    startDate: loan.startDate,
    endDate: loan.endDate,
    purpose: loan.purpose ?? null,
    overdue: isOverdue(loan),
    createdAt: loan.createdAt,
    updatedAt: loan.updatedAt,
    ...(isPopulated(loan.user) && {
      user: { id: String(loan.user._id), name: loan.user.name, email: loan.user.email },
    }),
    ...(isPopulated(loan.equipment) && {
      equipment: {
        id: String(loan.equipment._id),
        name: loan.equipment.name,
        category: loan.equipment.category,
        imageUrl: loan.equipment.imageUrl ?? null,
        location: loan.equipment.location ?? null,
      },
    }),
  };
}

export function toActivityDto(entry) {
  return {
    id: String(entry._id),
    action: entry.action,
    entity: entry.entity,
    entityId: entry.entityId,
    meta: entry.meta,
    createdAt: entry.createdAt,
    ...(isPopulated(entry.actor) && {
      actor: { id: String(entry.actor._id), name: entry.actor.name, role: lower(entry.actor.role) },
    }),
  };
}

export function toWaitlistDto(entry, position) {
  return {
    id: String(entry._id),
    userId: refId(entry.user),
    equipmentId: refId(entry.equipment),
    quantity: entry.quantity,
    position,
    notifiedAt: entry.notifiedAt ?? null,
    createdAt: entry.createdAt,
    ...(isPopulated(entry.equipment) && {
      equipment: {
        id: String(entry.equipment._id),
        name: entry.equipment.name,
        category: entry.equipment.category,
        availableQuantity: entry.equipment.availableQuantity,
        totalQuantity: entry.equipment.totalQuantity,
      },
    }),
  };
}

export const ok = (res, data, { status = 200, meta } = {}) =>
  res.status(status).json({ success: true, data, ...(meta && { meta }) });
