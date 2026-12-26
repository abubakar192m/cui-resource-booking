const lower = (value) => (value ? String(value).toLowerCase() : value);

export function toUserDto(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: lower(user.role),
    ...(user.createdAt && { createdAt: user.createdAt }),
  };
}

export function toEquipmentDto(eq) {
  return {
    id: eq.id,
    name: eq.name,
    description: eq.description,
    category: eq.category,
    location: eq.location,
    imageUrl: eq.imageUrl,
    totalQuantity: eq.totalQuantity,
    availableQuantity: eq.availableQuantity,
    isActive: eq.isActive,
    createdAt: eq.createdAt,
    updatedAt: eq.updatedAt,
  };
}

export function toLoanDto(loan) {
  return {
    id: loan.id,
    userId: loan.userId,
    equipmentId: loan.equipmentId,
    quantity: loan.quantity,
    status: lower(loan.status),
    startDate: loan.startDate,
    endDate: loan.endDate,
    purpose: loan.purpose,
    createdAt: loan.createdAt,
    updatedAt: loan.updatedAt,
    ...(loan.user && {
      user: { id: loan.user.id, name: loan.user.name, email: loan.user.email },
    }),
    ...(loan.equipment && {
      equipment: {
        id: loan.equipment.id,
        name: loan.equipment.name,
        category: loan.equipment.category,
        imageUrl: loan.equipment.imageUrl,
        location: loan.equipment.location,
      },
    }),
  };
}

export function toActivityDto(entry) {
  return {
    id: entry.id,
    action: entry.action,
    entity: entry.entity,
    entityId: entry.entityId,
    meta: entry.meta,
    createdAt: entry.createdAt,
    ...(entry.actor && {
      actor: { id: entry.actor.id, name: entry.actor.name, role: lower(entry.actor.role) },
    }),
  };
}

export const ok = (res, data, { status = 200, meta } = {}) =>
  res.status(status).json({ success: true, data, ...(meta && { meta }) });
