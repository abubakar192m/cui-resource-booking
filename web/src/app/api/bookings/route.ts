import Joi from 'joi';
import { revalidateTag } from 'next/cache';
import { apiFetch } from '@/lib/api';
import { resourceTag } from '@/lib/resources';
import { json, readJson, withRole } from '@/lib/route-helpers';
import type { Loan } from '@/lib/types';

// A first check before the API (which validates again). Unknown fields are dropped.
const createSchema = Joi.object({
  resourceId: Joi.string().hex().length(24).required().messages({
    'any.required': 'Choose an item to borrow.',
    'string.empty': 'Choose an item to borrow.',
    'string.hex': 'Choose an item to borrow.',
    'string.length': 'Choose an item to borrow.',
  }),
  quantity: Joi.number().integer().min(1).max(50).default(1).messages({
    'number.base': 'Quantity must be a whole number.',
    'number.integer': 'Quantity must be a whole number.',
    'number.min': 'Quantity must be at least 1.',
    'number.max': 'Quantity can be at most 50.',
  }),
  purpose: Joi.string().trim().max(500).allow(''),
  startDate: Joi.string().isoDate(),
  endDate: Joi.string().isoDate(),
}).options({ stripUnknown: true });

const STATUSES = new Set(['pending', 'confirmed', 'completed', 'cancelled']);

// The signed-in student's loans: GET /api/v1/bookings/mine
export const GET = withRole('student', {}, async ({ req, token, correlationId }) => {
  const status = req.nextUrl.searchParams.get('status');
  const query = status && STATUSES.has(status) ? `?status=${status}` : '';
  const res = await apiFetch<{ data: Loan[] }>(`/api/v1/bookings/mine${query}`, {
    token: token.accessToken,
    correlationId,
    cache: 'no-store',
  });
  return json(res, 200, correlationId);
});

// Request a loan: POST /api/v1/bookings. A 409 from the API is passed on as a 409.
export const POST = withRole('student', { mutating: true }, async ({ req, token, correlationId }) => {
  const { value, error } = createSchema.validate((await readJson(req)) ?? {});
  if (error) {
    return json({ message: error.details[0].message, code: 'VALIDATION_ERROR', correlationId }, 422, correlationId);
  }
  const res = await apiFetch<{ data: Loan }>('/api/v1/bookings', {
    method: 'POST',
    body: value,
    token: token.accessToken,
    correlationId,
  });
  // The detail page is ISR; refresh its count now instead of within 60 s.
  revalidateTag(resourceTag(res.data.equipmentId));
  return json(res, 201, correlationId);
});
