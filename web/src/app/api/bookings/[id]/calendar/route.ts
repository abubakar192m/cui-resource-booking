import { apiFetch } from '@/lib/api';
import { calendarFileName, loanCalendar } from '@/lib/ics';
import { isObjectId } from '@/lib/ids';
import { json, withRole } from '@/lib/route-helpers';
import type { Loan } from '@/lib/types';

// The student's own loan as a calendar file. The API answers 404 for another student's loan.
export const GET = withRole<{ id: string }>('student', {}, async ({ req, token, correlationId, params }) => {
  if (!isObjectId(params.id)) {
    return json({ message: 'Loan not found', code: 'NOT_FOUND', correlationId }, 404, correlationId);
  }
  const { data: loan } = await apiFetch<{ data: Loan }>(`/api/loans/${params.id}`, {
    token: token.accessToken,
    correlationId,
    cache: 'no-store',
  });
  return new Response(loanCalendar(loan, { host: req.nextUrl.hostname }), {
    status: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${calendarFileName(loan)}"`,
      'Cache-Control': 'private, no-store',
      'x-correlation-id': correlationId,
    },
  });
});
