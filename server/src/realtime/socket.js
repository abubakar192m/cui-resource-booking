import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { env } from '../config/env.js';
import { verifyAccessToken } from '../middleware/authenticate.js';
import { logger } from '../utils/logger.js';
import { verifySocketTicket } from './tickets.js';

let io = null;

export const rooms = {
  user: (userId) => `user:${userId}`,
  staff: 'staff',
};

export function initSocket(httpServer, { pubClient, subClient } = {}) {
  io = new Server(httpServer, {
    cors: { origin: env.clientUrl, credentials: true },
  });

  if (pubClient && subClient) io.adapter(createAdapter(pubClient, subClient));

  // Either a short-lived socket ticket (the web app: signed-in users and guests) or an access
  // token (midterm clients). A connection with neither is refused.
  io.use((socket, next) => {
    const { ticket, token } = socket.handshake.auth ?? {};
    if (!ticket && !token) return next(new Error('UNAUTHORIZED'));
    try {
      socket.data.user = ticket ? verifySocketTicket(ticket) : verifyAccessToken(token);
      next();
    } catch {
      next(new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket) => {
    const { id, role } = socket.data.user;
    // Guests join no room: they receive only the broadcasts (availability:changed, equipment:changed).
    if (id) socket.join(rooms.user(id));
    if (role === 'STAFF' || role === 'ADMIN') socket.join(rooms.staff);
    socket.emit('session:ready', { instance: env.instanceId });
    logger.info(`socket connected user=${id} role=${role}`);
  });

  return io;
}

export const getIo = () => io;

export async function closeSocket() {
  if (io) await new Promise((resolve) => io.close(() => resolve()));
  io = null;
}

const now = () => new Date().toISOString();

export const realtime = {
  availabilityChanged({ equipmentId, availableQuantity, totalQuantity }) {
    io?.emit('availability:changed', { equipmentId, availableQuantity, totalQuantity, at: now() });
  },

  loanUpdated(ownerId, { loanId, status, equipmentId, equipmentName, quantity }) {
    // Chained .to() targets the union of both rooms; a socket in both receives it once.
    io?.to(rooms.user(ownerId))
      .to(rooms.staff)
      .emit('loan:updated', { loanId, status, equipmentId, equipmentName, quantity, at: now() });
  },

  loanCreated(ownerId, loanDto) {
    io?.to(rooms.staff).to(rooms.user(ownerId)).emit('loan:created', loanDto);
  },

  // Only to the waiting student: units they asked for are free again.
  waitlistAvailable(userId, { equipmentId, equipmentName, quantity, availableQuantity }) {
    io?.to(rooms.user(userId)).emit('waitlist:available', {
      equipmentId,
      equipmentName,
      quantity,
      availableQuantity,
      at: now(),
    });
  },

  // Staff asked the student to bring an overdue loan back.
  loanReminder(userId, { loanId, equipmentName, endDate, daysOverdue }) {
    io?.to(rooms.user(userId)).emit('loan:reminder', {
      loanId,
      equipmentName,
      endDate,
      daysOverdue,
      at: now(),
    });
  },

  equipmentChanged(equipmentId, action) {
    io?.emit('equipment:changed', { equipmentId, action, at: now() });
  },
};
