import { revalidateTag } from 'next/cache';
import { apiFetch } from '@/lib/api';
import { isObjectId } from '@/lib/ids';
import { resourceTag } from '@/lib/resources';
import { json, withRole } from '@/lib/route-helpers';
import type { Loan } from '@/lib/types';

// The student cancels their own loan through the midterm route (PATCH /api/loans/:id/cancel).
// Another student's loan answers 404 from the API, which is passed on.
export const PATCH = withRole<{ id: string }>(
  'student',
  { mutating: true },
  async ({ token, correlationId, params }) => {
    if (!isObjectId(params.id)) {
      return json({ message: 'Loan not found', code: 'NOT_FOUND', correlationId }, 404, correlationId);
    }
    const res = await apiFetch<{ data: Loan }>(`/api/loans/${params.id}/cancel`, {
      method: 'PATCH',
      token: token.accessToken,
      correlationId,
    });
    revalidateTag(resourceTag(res.data.equipmentId));
    return json(res, 200, correlationId);
  },
);
