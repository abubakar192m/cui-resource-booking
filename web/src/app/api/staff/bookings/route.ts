import { json, withRole } from '@/lib/route-helpers';
import { listStaffBookings } from '@/lib/staff';

// Every loan, for staff only (checked here again, not only by middleware).
export const GET = withRole('staff', {}, async ({ req, token, correlationId }) => {
  const sp = req.nextUrl.searchParams;
  const res = await listStaffBookings(
    { status: sp.get('status'), page: sp.get('page') },
    token.accessToken,
    correlationId,
  );
  return json(res, 200, correlationId);
});
