import { apiFetch } from '@/lib/api';
import { createEquipmentSchema } from '@/lib/equipment-schema';
import { json, readJson, withRole } from '@/lib/route-helpers';
import type { Resource } from '@/lib/types';

// Staff add an item: POST /api/equipment (midterm route, staff only on the API too).
export const POST = withRole('staff', { mutating: true }, async ({ req, token, correlationId }) => {
  const { value, error } = createEquipmentSchema.validate((await readJson(req)) ?? {});
  if (error) {
    return json({ message: error.details[0].message, code: 'VALIDATION_ERROR', correlationId }, 422, correlationId);
  }
  const res = await apiFetch<{ data: Resource }>('/api/equipment', {
    method: 'POST',
    body: value,
    token: token.accessToken,
    correlationId,
  });
  return json({ data: res.data }, 201, correlationId);
});
