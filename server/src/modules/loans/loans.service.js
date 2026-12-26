import { prisma, TX_OPTIONS } from '../../config/prisma.js';
import { realtime } from '../../realtime/socket.js';
import { ApiError } from '../../utils/ApiError.js';
import { toLoanDto } from '../../utils/serializers.js';
import { logActivity } from '../activity/activity.service.js';
import * as stockCache from '../equipment/equipment.cache.js';
import { canTransition, RELEASING_STATUSES } from './loan.stateMachine.js';

const LOAN_INCLUDE = {
  user: { select: { id: true, name: true, email: true } },
  equipment: { select: { id: true, name: true, category: true, imageUrl: true, location: true } },
};

const ACTION_BY_STATUS = {
  CONFIRMED: 'LOAN_CONFIRMED',
  COMPLETED: 'LOAN_COMPLETED',
  CANCELLED: 'LOAN_CANCELLED',
};

const notFound = () => ApiError.notFound('Loan not found');

// The conditional UPDATE is the stock check: the row lock makes a concurrent request
// re-check availableQuantity against the committed value, so stock can't be oversold.
export async function createLoan(equipmentId, { quantity, startDate, endDate, purpose }, user) {
  const { loan, stock } = await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw`
      UPDATE "Equipment"
      SET "availableQuantity" = "availableQuantity" - ${quantity}, "updatedAt" = now()
      WHERE id = ${equipmentId} AND "isActive" = true AND "availableQuantity" >= ${quantity}
      RETURNING "availableQuantity", "totalQuantity"`;

    if (rows.length === 0) {
      const eq = await tx.equipment.findUnique({ where: { id: equipmentId } });
      if (!eq || !eq.isActive) throw ApiError.notFound('Equipment not found');
      throw ApiError.conflict('NOT_ENOUGH_UNITS', 'Not enough units left', {
        availableQuantity: eq.availableQuantity,
        requestedQuantity: quantity,
      });
    }

    const created = await tx.loan.create({
      data: { userId: user.id, equipmentId, quantity, startDate, endDate, purpose },
      include: LOAN_INCLUDE,
    });
    await logActivity(tx, {
      actorId: user.id,
      action: 'LOAN_CREATED',
      entity: 'Loan',
      entityId: created.id,
      meta: { equipmentId, equipmentName: created.equipment.name, quantity },
    });
    return { loan: created, stock: rows[0] };
  }, TX_OPTIONS);

  const dto = toLoanDto(loan);
  await stockCache.adjustStock(equipmentId, -quantity);
  realtime.availabilityChanged({
    equipmentId,
    availableQuantity: stock.availableQuantity,
    totalQuantity: stock.totalQuantity,
  });
  realtime.loanCreated(user.id, dto);
  return dto;
}

// updateMany guarded by the current status acts as compare-and-set, so units are released once.
export async function transitionLoan(loanId, nextStatus, user) {
  const { loan, stock } = await prisma.$transaction(async (tx) => {
    const current = await tx.loan.findUnique({ where: { id: loanId }, include: LOAN_INCLUDE });
    // Students get 404 (not 403) for other students' loans so existence is not leaked.
    if (!current || (user.role === 'STUDENT' && current.userId !== user.id)) throw notFound();

    const invalid = () =>
      ApiError.conflict(
        'INVALID_TRANSITION',
        `Cannot change a ${current.status.toLowerCase()} loan to ${nextStatus.toLowerCase()}`,
        { from: current.status.toLowerCase(), to: nextStatus.toLowerCase() },
      );
    if (!canTransition(current.status, nextStatus)) throw invalid();

    const { count } = await tx.loan.updateMany({
      where: { id: loanId, status: current.status },
      data: { status: nextStatus },
    });
    if (count === 0) throw invalid();

    let released = null;
    if (RELEASING_STATUSES.includes(nextStatus)) {
      [released] = await tx.$queryRaw`
        UPDATE "Equipment"
        SET "availableQuantity" = "availableQuantity" + ${current.quantity}, "updatedAt" = now()
        WHERE id = ${current.equipmentId}
        RETURNING "availableQuantity", "totalQuantity"`;
    }

    await logActivity(tx, {
      actorId: user.id,
      action: ACTION_BY_STATUS[nextStatus],
      entity: 'Loan',
      entityId: loanId,
      meta: {
        equipmentId: current.equipmentId,
        equipmentName: current.equipment.name,
        quantity: current.quantity,
        studentName: current.user.name,
        from: current.status,
        to: nextStatus,
      },
    });

    return { loan: { ...current, status: nextStatus, updatedAt: new Date() }, stock: released };
  }, TX_OPTIONS);

  if (stock) {
    await stockCache.adjustStock(loan.equipmentId, loan.quantity);
    realtime.availabilityChanged({
      equipmentId: loan.equipmentId,
      availableQuantity: stock.availableQuantity,
      totalQuantity: stock.totalQuantity,
    });
  }
  realtime.loanUpdated(loan.userId, {
    loanId: loan.id,
    status: loan.status.toLowerCase(),
    equipmentId: loan.equipmentId,
    equipmentName: loan.equipment.name,
    quantity: loan.quantity,
  });
  return toLoanDto(loan);
}

export async function getLoan(loanId, user) {
  const loan = await prisma.loan.findUnique({ where: { id: loanId }, include: LOAN_INCLUDE });
  if (!loan || (user.role === 'STUDENT' && loan.userId !== user.id)) throw notFound();
  return toLoanDto(loan);
}

export async function listMyLoans(userId, { status }) {
  const loans = await prisma.loan.findMany({
    where: { userId, ...(status && { status }) },
    orderBy: { createdAt: 'desc' },
    include: LOAN_INCLUDE,
  });
  return loans.map(toLoanDto);
}

export async function listLoans({ status, search, page, pageSize }) {
  const where = {
    ...(status && { status }),
    ...(search && {
      OR: [
        { user: { name: { contains: search, mode: 'insensitive' } } },
        { user: { email: { contains: search, mode: 'insensitive' } } },
        { equipment: { name: { contains: search, mode: 'insensitive' } } },
      ],
    }),
  };
  const [loans, total] = await prisma.$transaction([
    prisma.loan.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: LOAN_INCLUDE,
    }),
    prisma.loan.count({ where }),
  ]);
  return {
    items: loans.map(toLoanDto),
    meta: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  };
}

export async function listLoansForEquipment(equipmentId, { status }) {
  const equipment = await prisma.equipment.findUnique({
    where: { id: equipmentId },
    select: { id: true },
  });
  if (!equipment) throw ApiError.notFound('Equipment not found');
  const loans = await prisma.loan.findMany({
    where: { equipmentId, ...(status && { status }) },
    orderBy: { createdAt: 'desc' },
    include: LOAN_INCLUDE,
  });
  return loans.map(toLoanDto);
}
