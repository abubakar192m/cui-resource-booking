import { revalidateTag } from 'next/cache';
import { apiFetch } from '@/lib/api';
import { isObjectId } from '@/lib/ids';
import { resourceTag } from '@/lib/resources';
import { json, readJson, withRole } from '@/lib/route-helpers';
import type { Loan } from '@/lib/types';

const STATUSES = ['pending', 'confirmed', 'completed', 'cancelled'];

// Staff move a loan forward: PATCH /api/v1/bookings/:id/status. Backward or skipped changes
// come back from the API as 409 and are passed on.
export const PATCH = withRole<{ id: string }>(
  'staff',
  { mutating: true },
  async ({ req, token, correlationId, params }) => {
    if (!isObjectId(params.id)) {
      return json({ message: 'Loan not found', code: 'NOT_FOUND', correlationId }, 404, correlationId);
    }
    const body = (await readJson(req)) as { status?: unknown } | undefined;
    const status = typeof body?.status === 'string' ? body.status.toLowerCase() : '';
    if (!STATUSES.includes(status)) {
      return json(
        { message: `Status must be one of ${STATUSES.join(', ')}.`, code: 'VALIDATION_ERROR', correlationId },
        422,
        correlationId,
      );
    }
    const res = await apiFetch<{ data: Loan }>(`/api/v1/bookings/${params.id}/status`, {
      method: 'PATCH',
      body: { status },
      token: token.accessToken,
      correlationId,
    });
    revalidateTag(resourceTag(res.data.equipmentId));
    return json(res, 200, correlationId);
  },
);
