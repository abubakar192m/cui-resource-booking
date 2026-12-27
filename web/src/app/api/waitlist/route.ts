import Joi from 'joi';
import { apiFetch } from '@/lib/api';
import { json, readJson, withRole } from '@/lib/route-helpers';
import type { WaitlistEntry } from '@/lib/types';

const joinSchema = Joi.object({
  resourceId: Joi.string().hex().length(24).required().messages({
    'any.required': 'Choose an item.',
    'string.empty': 'Choose an item.',
    'string.hex': 'Choose an item.',
    'string.length': 'Choose an item.',
  }),
  quantity: Joi.number().integer().min(1).max(50).default(1).messages({
    'number.base': 'Quantity must be a whole number.',
    'number.integer': 'Quantity must be a whole number.',
    'number.min': 'Quantity must be at least 1.',
    'number.max': 'Quantity can be at most 50.',
  }),
}).options({ stripUnknown: true });

// The signed-in student's queue places: GET /api/v1/waitlist/mine
export const GET = withRole('student', {}, async ({ token, correlationId }) => {
  const res = await apiFetch<{ data: WaitlistEntry[] }>('/api/v1/waitlist/mine', {
    token: token.accessToken,
    correlationId,
    cache: 'no-store',
  });
  return json(res, 200, correlationId);
});

// Join (or change the quantity of) the queue: POST /api/v1/waitlist.
export const POST = withRole('student', { mutating: true }, async ({ req, token, correlationId }) => {
  const { value, error } = joinSchema.validate((await readJson(req)) ?? {});
  if (error) {
    return json({ message: error.details[0].message, code: 'VALIDATION_ERROR', correlationId }, 422, correlationId);
  }
  const res = await apiFetch<{ data: WaitlistEntry }>('/api/v1/waitlist', {
    method: 'POST',
    body: value,
    token: token.accessToken,
    correlationId,
  });
  // The API's 201 (joined) and 200 (quantity changed, place kept) are both a success here;
  // the body carries the place in line either way.
  return json(res, 200, correlationId);
});
