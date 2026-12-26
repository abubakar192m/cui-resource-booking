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

export interface ApiErrorBody {
  success: false;
  code: string;
  message: string;
  correlationId?: string;
  details?: unknown;
}
