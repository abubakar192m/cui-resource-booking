import { apiFetch } from '@/lib/api';
import { isObjectId } from '@/lib/ids';
import { json, withRole } from '@/lib/route-helpers';

// Leave the queue for an item: DELETE /api/v1/waitlist/:resourceId
export const DELETE = withRole<{ resourceId: string }>(
  'student',
  { mutating: true },
  async ({ token, correlationId, params }) => {
    if (!isObjectId(params.resourceId)) {
      return json({ message: 'Equipment not found', code: 'NOT_FOUND', correlationId }, 404, correlationId);
    }
    await apiFetch(`/api/v1/waitlist/${params.resourceId}`, {
      method: 'DELETE',
      token: token.accessToken,
      correlationId,
    });
    return new Response(null, { status: 204, headers: { 'x-correlation-id': correlationId } });
  },
);
