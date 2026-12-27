import type { Loan, LoanStatus } from '@/lib/types';

export const MY_LOANS_KEY = ['bookings', 'mine'] as const;
export const MY_WAITLIST_KEY = ['waitlist', 'mine'] as const;

// A loan in the list; `saving` marks the optimistic row added before the API answers.
export type ListedLoan = Loan & { saving?: boolean };

export interface ResourceOption {
  id: string;
  name: string;
  category: string;
  location: string | null;
  availableQuantity: number;
  totalQuantity: number;
}

export const STATUS_TEXT: Record<LoanStatus, string> = {
  pending: 'Waiting for staff',
  confirmed: 'Confirmed: ready to collect',
  completed: 'Returned',
  cancelled: 'Cancelled',
};
