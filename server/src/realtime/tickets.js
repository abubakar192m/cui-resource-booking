import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

// Socket tickets are short-lived JWTs signed with their own key (derived from the access secret),
// so a ticket can never be used as an API access token and an access token is not a ticket.
export const TICKET_TTL_SECONDS = 60;
const ticketKey = () => `${env.jwtAccessSecret}:socket-ticket`;

export const GUEST = { id: null, role: 'GUEST' };

export function signSocketTicket(user = GUEST) {
  return jwt.sign({ role: user.role }, ticketKey(), {
    audience: 'socket',
    expiresIn: TICKET_TTL_SECONDS,
    jwtid: randomUUID(),
    ...(user.id ? { subject: String(user.id) } : {}),
  });
}

export function verifySocketTicket(ticket) {
  const payload = jwt.verify(ticket, ticketKey(), { audience: 'socket' });
  return payload.sub ? { id: payload.sub, role: payload.role } : GUEST;
}
