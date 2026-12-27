import { apiFetch } from './api';
import type { Loan, LoanStatus } from './types';

export const STAFF_STATUSES: LoanStatus[] = ['pending', 'confirmed', 'completed', 'cancelled'];
export const STAFF_PAGE_SIZE = 20;

export interface StaffPageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export const cleanStatus = (value: string | null | undefined): LoanStatus | null =>
  STAFF_STATUSES.includes(value as LoanStatus) ? (value as LoanStatus) : null;

const cleanPage = (value: string | null | undefined) => {
  const page = Number(value);
  return Number.isInteger(page) && page >= 1 ? page : 1;
};

// Every loan (staff list, GET /api/v1/bookings), newest first.
export function listStaffBookings(
  query: { status?: string | null; page?: string | null },
  accessToken: string,
  correlationId?: string,
) {
  const params = new URLSearchParams({
    page: String(cleanPage(query.page)),
    pageSize: String(STAFF_PAGE_SIZE),
  });
  const status = cleanStatus(query.status);
  if (status) params.set('status', status);
  return apiFetch<{ data: Loan[]; meta: StaffPageMeta }>(`/api/v1/bookings?${params}`, {
    token: accessToken,
    correlationId,
    cache: 'no-store',
  });
}
