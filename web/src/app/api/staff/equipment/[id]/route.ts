import { revalidateTag } from 'next/cache';
import { apiFetch } from '@/lib/api';
import { updateEquipmentSchema } from '@/lib/equipment-schema';
import { isObjectId } from '@/lib/ids';
import { resourceTag } from '@/lib/resources';
import { json, readJson, withRole } from '@/lib/route-helpers';
import type { Resource } from '@/lib/types';

type Params = { id: string };

const notFound = (correlationId: string) =>
  json({ message: 'Equipment not found', code: 'NOT_FOUND', correlationId }, 404, correlationId);

// Staff edit an item. Lowering the total below the units on loan is refused by the API (409).
export const PUT = withRole<Params>('staff', { mutating: true }, async ({ req, token, correlationId, params }) => {
  if (!isObjectId(params.id)) return notFound(correlationId);
  const { value, error } = updateEquipmentSchema.validate((await readJson(req)) ?? {});
  if (error) {
    return json({ message: error.details[0].message, code: 'VALIDATION_ERROR', correlationId }, 422, correlationId);
  }
  const res = await apiFetch<{ data: Resource }>(`/api/equipment/${params.id}`, {
    method: 'PUT',
    body: value,
    token: token.accessToken,
    correlationId,
  });
  revalidateTag(resourceTag(params.id));
  return json({ data: res.data }, 200, correlationId);
});

// Staff remove an item (soft delete). An item with pending or confirmed loans is refused (409).
export const DELETE = withRole<Params>('staff', { mutating: true }, async ({ token, correlationId, params }) => {
  if (!isObjectId(params.id)) return notFound(correlationId);
  await apiFetch<null>(`/api/equipment/${params.id}`, {
    method: 'DELETE',
    token: token.accessToken,
    correlationId,
  });
  revalidateTag(resourceTag(params.id));
  return new Response(null, { status: 204, headers: { 'x-correlation-id': correlationId } });
});
