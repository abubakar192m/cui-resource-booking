export const TRANSITIONS = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

export const canTransition = (from, to) => (TRANSITIONS[from] ?? []).includes(to);

export const ACTIVE_STATUSES = ['PENDING', 'CONFIRMED'];
export const RELEASING_STATUSES = ['COMPLETED', 'CANCELLED'];
