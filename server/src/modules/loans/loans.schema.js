import { z } from 'zod';

const DAY_MS = 24 * 60 * 60 * 1000;
export const MAX_LOAN_DAYS = 30;

const startOfTodayUtc = () => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
};

const statusParam = z
  .enum([
    'pending',
    'confirmed',
    'completed',
    'cancelled',
    'PENDING',
    'CONFIRMED',
    'COMPLETED',
    'CANCELLED',
  ])
  .transform((s) => s.toUpperCase())
  .optional();

export const idParams = z.object({ id: z.string().trim().min(1).max(64) });

export const statusQuery = z.object({ status: statusParam });

export const listLoansQuery = z.object({
  status: statusParam,
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const createLoanSchema = z
  .object({
    quantity: z.coerce
      .number({ invalid_type_error: 'Quantity must be a number' })
      .int('Quantity must be a whole number')
      .min(1, 'Quantity must be at least 1')
      .max(50, 'Quantity cannot exceed 50'),
    startDate: z.coerce.date({ invalid_type_error: 'Start date is invalid' }),
    endDate: z.coerce.date({ invalid_type_error: 'End date is invalid' }),
    purpose: z
      .string()
      .trim()
      .max(500)
      .nullable()
      .optional()
      .transform((v) => v || null),
  })
  .superRefine((v, ctx) => {
    if (v.startDate < startOfTodayUtc()) {
      ctx.addIssue({
        code: 'custom',
        path: ['startDate'],
        message: 'Start date cannot be in the past',
      });
    }
    if (v.endDate <= v.startDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'End date must be after the start date',
      });
    } else if (v.endDate - v.startDate > MAX_LOAN_DAYS * DAY_MS) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: `A loan cannot be longer than ${MAX_LOAN_DAYS} days`,
      });
    }
  });
