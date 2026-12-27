// Shapes returned by the Express API (/api/v1).

export type Role = 'student' | 'staff' | 'admin';

export type LoanStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';

export interface Resource {
  id: string;
  name: string;
  description: string | null;
  category: string;
  location: string | null;
  imageUrl: string | null;
  totalQuantity: number;
  availableQuantity: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Loan {
  id: string;
  userId: string;
  equipmentId: string;
  quantity: number;
  status: LoanStatus;
  startDate: string;
  endDate: string;
  purpose: string | null;
  /** Confirmed and past its end date. */
  overdue?: boolean;
  createdAt: string;
  updatedAt: string;
  user?: { id: string; name: string; email: string };
  equipment?: {
    id: string;
    name: string;
    category: string;
    imageUrl: string | null;
    location: string | null;
  };
}

export interface WaitlistEntry {
  id: string;
  userId: string;
  equipmentId: string;
  quantity: number;
  /** 1 = first in line. */
  position: number;
  /** When the student was told the units are free again. */
  notifiedAt: string | null;
  createdAt: string;
  equipment?: {
    id: string;
    name: string;
    category: string;
    availableQuantity: number;
    totalQuantity: number;
  };
}

export interface Insights {
  generatedAt: string;
  totals: { pending: number; confirmed: number; completed: number; cancelled: number; overdue: number };
  utilization: { onLoan: number; total: number; ratio: number };
  categories: { category: string; items: number; total: number; onLoan: number; ratio: number }[];
  topItems: { id: string; name: string; category: string; loans: number; units: number }[];
  weekly: { weekStart: string; requests: number; units: number }[];
  overdue: (Loan & { daysOverdue: number })[];
  waitlist: { id: string; name: string; waiting: number; units: number }[];
}

export interface ApiErrorBody {
  success: false;
  code: string;
  message: string;
  correlationId?: string;
  details?: unknown;
}
