/**
 * @jest-environment node
 */
import request from 'supertest';
import { ApiError, apiFetch } from '@/lib/api';
import { readToken } from '@/lib/session';
import { serveRoute } from '../../../../test/serve-route';
import { GET as calendar } from '../bookings/[id]/calendar/route';
import { POST as remind } from '../staff/bookings/[id]/remind/route';
import { GET as listWaitlist, POST as joinWaitlist } from '../waitlist/route';
import { DELETE as leaveWaitlist } from '../waitlist/[resourceId]/route';

jest.mock('@/lib/session', () => ({ readToken: jest.fn() }));
jest.mock('@/lib/api', () => ({ ...jest.requireActual('@/lib/api'), apiFetch: jest.fn() }));

const mockedToken = readToken as jest.MockedFunction<typeof readToken>;
const mockedApi = apiFetch as jest.MockedFunction<typeof apiFetch>;
const token = (role: 'student' | 'staff') =>
  ({ id: 'u1', role, accessToken: `${role}-token`, accessTokenExpires: Date.now() + 60_000 }) as never;
const HOST = '127.0.0.1';
const ORIGIN = `http://${HOST}`;
const ID = '6b303ed002a532a24937ed34';

beforeEach(() => {
  mockedToken.mockReset();
  mockedApi.mockReset();
});

describe('/api/waitlist', () => {
  const app = serveRoute(joinWaitlist);
  const post = () => request(app).post('/api/waitlist').set('Host', HOST).set('Origin', ORIGIN);

  it('POST passes the place in line through, with unknown fields dropped', async () => {
    mockedToken.mockResolvedValue(token('student'));
    mockedApi.mockResolvedValue({ success: true, data: { id: 'w1', position: 2 } });
    const res = await post().send({ resourceId: ID, quantity: 1, role: 'admin' });
    expect(res.status).toBe(200);
    expect(res.body.data.position).toBe(2);
    expect(mockedApi).toHaveBeenCalledWith(
      '/api/v1/waitlist',
      expect.objectContaining({ method: 'POST', body: { resourceId: ID, quantity: 1 }, token: 'student-token' }),
    );
  });

  it('POST 422 for a missing item, before the API', async () => {
    mockedToken.mockResolvedValue(token('student'));
    const res = await post().send({});
    expect(res.status).toBe(422);
    expect(res.body.message).toBe('Choose an item.');
    expect(mockedApi).not.toHaveBeenCalled();
  });

  it('POST passes the API 409 on unchanged, and refuses another site (403)', async () => {
    mockedToken.mockResolvedValue(token('student'));
    mockedApi.mockRejectedValue(
      new ApiError(409, 'UNITS_AVAILABLE', 'Enough units are free now: request the loan instead', 'c1'),
    );
    const res = await post().send({ resourceId: ID });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ code: 'UNITS_AVAILABLE', correlationId: 'c1' });

    const cross = await request(app).post('/api/waitlist').set('Host', HOST).set('Origin', 'http://evil.test').send({ resourceId: ID });
    expect(cross.status).toBe(403);
  });

  it('GET is for students only (403 staff, 401 signed out)', async () => {
    const list = serveRoute(listWaitlist);
    mockedToken.mockResolvedValue(token('staff'));
    expect((await request(list).get('/api/waitlist')).status).toBe(403);
    mockedToken.mockResolvedValue(null);
    expect((await request(list).get('/api/waitlist')).status).toBe(401);
    mockedToken.mockResolvedValue(token('student'));
    mockedApi.mockResolvedValue({ success: true, data: [] });
    expect((await request(list).get('/api/waitlist')).body).toEqual({ success: true, data: [] });
  });

  it('DELETE answers 204, and 404 for a bad id without calling the API', async () => {
    mockedToken.mockResolvedValue(token('student'));
    mockedApi.mockResolvedValue(null);
    const ok = serveRoute(leaveWaitlist, { resourceId: ID });
    const res = await request(ok).delete(`/api/waitlist/${ID}`).set('Host', HOST).set('Origin', ORIGIN);
    expect(res.status).toBe(204);
    expect(mockedApi).toHaveBeenCalledWith(`/api/v1/waitlist/${ID}`, expect.objectContaining({ method: 'DELETE' }));

    mockedApi.mockClear();
    const bad = serveRoute(leaveWaitlist, { resourceId: 'nope' });
    expect((await request(bad).delete('/api/waitlist/nope').set('Host', HOST).set('Origin', ORIGIN)).status).toBe(404);
    expect(mockedApi).not.toHaveBeenCalled();
  });
});

describe('POST /api/staff/bookings/:id/remind', () => {
  const app = serveRoute(remind, { id: ID });
  const post = () => request(app).post(`/api/staff/bookings/${ID}/remind`).set('Host', HOST).set('Origin', ORIGIN);

  it('200 for staff, 403 for a student', async () => {
    mockedToken.mockResolvedValue(token('staff'));
    mockedApi.mockResolvedValue({ success: true, data: { loanId: ID, daysOverdue: 4 } });
    expect((await post()).body.data.daysOverdue).toBe(4);
    mockedToken.mockResolvedValue(token('student'));
    expect((await post()).status).toBe(403);
  });

  it('passes the API 409 NOT_OVERDUE on', async () => {
    mockedToken.mockResolvedValue(token('staff'));
    mockedApi.mockRejectedValue(new ApiError(409, 'NOT_OVERDUE', 'Only a confirmed loan past its end date can be reminded'));
    const res = await post();
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('NOT_OVERDUE');
  });
});

describe('GET /api/bookings/:id/calendar', () => {
  it('answers a .ics download for the student’s own loan', async () => {
    mockedToken.mockResolvedValue(token('student'));
    mockedApi.mockResolvedValue({
      success: true,
      data: {
        id: ID,
        quantity: 1,
        status: 'confirmed',
        startDate: '2026-12-20T00:00:00.000Z',
        endDate: '2026-12-27T00:00:00.000Z',
        purpose: null,
        equipment: { id: 'e1', name: 'Thermal Camera', category: 'Measurement', imageUrl: null, location: null },
      },
    });
    const res = await request(serveRoute(calendar, { id: ID })).get(`/api/bookings/${ID}/calendar`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('text/calendar; charset=utf-8');
    expect(res.headers['content-disposition']).toBe('attachment; filename="loan-thermal-camera.ics"');
    expect(res.text).toContain('SUMMARY:Return Thermal Camera (1 unit)');
    expect(mockedApi).toHaveBeenCalledWith(`/api/loans/${ID}`, expect.objectContaining({ token: 'student-token' }));
  });

  it('404 from the API (another student’s loan) is passed on', async () => {
    mockedToken.mockResolvedValue(token('student'));
    mockedApi.mockRejectedValue(new ApiError(404, 'NOT_FOUND', 'Loan not found'));
    expect((await request(serveRoute(calendar, { id: ID })).get(`/api/bookings/${ID}/calendar`)).status).toBe(404);
  });
});
