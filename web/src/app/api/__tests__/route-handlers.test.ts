/**
 * @jest-environment node
 */
// Supertest against the Route Handlers (the exam's fallback when Playwright cannot run).
import request from 'supertest';
import { ApiError, apiFetch } from '@/lib/api';
import { readToken } from '@/lib/session';
import { serveRoute } from '../../../../test/serve-route';
import { GET as staffBookings } from '../staff/bookings/route';
import { POST as createBooking } from '../bookings/route';

jest.mock('@/lib/session', () => ({ readToken: jest.fn() }));
jest.mock('@/lib/api', () => ({ ...jest.requireActual('@/lib/api'), apiFetch: jest.fn() }));
jest.mock('next/cache', () => ({ revalidateTag: jest.fn() }));

const mockedToken = readToken as jest.MockedFunction<typeof readToken>;
const mockedApi = apiFetch as jest.MockedFunction<typeof apiFetch>;
const token = (role: 'student' | 'staff') =>
  ({ id: 'u1', role, accessToken: `${role}-token`, accessTokenExpires: Date.now() + 60_000 }) as never;

beforeEach(() => {
  mockedToken.mockReset();
  mockedApi.mockReset();
});

describe('GET /api/staff/bookings', () => {
  const app = serveRoute(staffBookings);

  it('401 when signed out, and the API is not called', async () => {
    mockedToken.mockResolvedValue(null);
    const res = await request(app).get('/api/staff/bookings');
    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ code: 'UNAUTHORIZED', message: expect.any(String) });
    expect(mockedApi).not.toHaveBeenCalled();
  });

  it('403 for a student (role checked again here)', async () => {
    mockedToken.mockResolvedValue(token('student'));
    const res = await request(app).get('/api/staff/bookings');
    expect(res.status).toBe(403);
    expect(mockedApi).not.toHaveBeenCalled();
  });

  it('200 for staff, with the token and correlation id sent on to the API', async () => {
    mockedToken.mockResolvedValue(token('staff'));
    const payload = { data: [{ id: 'l1' }], meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 } };
    mockedApi.mockResolvedValue(payload);
    const res = await request(app).get('/api/staff/bookings?status=pending').set('x-correlation-id', 'exam-28');
    expect(res.status).toBe(200);
    expect(res.body).toEqual(payload);
    expect(res.headers['x-correlation-id']).toBe('exam-28');
    expect(mockedApi).toHaveBeenCalledWith(
      '/api/v1/bookings?page=1&pageSize=20&status=pending',
      expect.objectContaining({ token: 'staff-token', correlationId: 'exam-28' }),
    );
  });
});

describe('POST /api/bookings', () => {
  const app = serveRoute(createBooking);
  // The handler compares Origin with its own URL, which comes from the Host header.
  const HOST = '127.0.0.1';
  const ORIGIN = `http://${HOST}`;

  it('refuses a request from another site', async () => {
    mockedToken.mockResolvedValue(token('student'));
    const res = await request(app)
      .post('/api/bookings')
      .set('Origin', 'https://evil.example')
      .send({ resourceId: '6b303ed002a532a24937ed34' });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('BAD_ORIGIN');
    expect(mockedApi).not.toHaveBeenCalled();
  });

  it('passes a 409 from the API through with its message', async () => {
    mockedToken.mockResolvedValue(token('student'));
    mockedApi.mockRejectedValue(new ApiError(409, 'NOT_ENOUGH_UNITS', 'Not enough units left', 'exam-28'));
    const res = await request(app)
      .post('/api/bookings')
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .send({ resourceId: '6b303ed002a532a24937ed34', quantity: 1 });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ message: 'Not enough units left', code: 'NOT_ENOUGH_UNITS' });
  });

  it('422 before calling the API when the item is missing', async () => {
    mockedToken.mockResolvedValue(token('student'));
    const res = await request(app).post('/api/bookings').set('Host', HOST).set('Origin', ORIGIN).send({});
    expect(res.status).toBe(422);
    expect(res.body.message).toBe('Choose an item to borrow.');
    expect(mockedApi).not.toHaveBeenCalled();
  });
});
