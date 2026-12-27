import { apiFetch } from '@/lib/api';
import { isObjectId } from '@/lib/ids';
import { json, withRole } from '@/lib/route-helpers';

// Staff remind a student about an overdue loan: POST /api/v1/bookings/:id/remind.
// A loan that is not overdue comes back from the API as 409 and is passed on.
export const POST = withRole<{ id: string }>('staff', { mutating: true }, async ({ token, correlationId, params }) => {
  if (!isObjectId(params.id)) {
    return json({ message: 'Loan not found', code: 'NOT_FOUND', correlationId }, 404, correlationId);
  }
  const res = await apiFetch(`/api/v1/bookings/${params.id}/remind`, {
    method: 'POST',
    token: token.accessToken,
    correlationId,
  });
  return json(res, 200, correlationId);
});
