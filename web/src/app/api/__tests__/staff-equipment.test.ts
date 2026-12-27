/**
 * @jest-environment node
 */
import request from 'supertest';
import { revalidateTag } from 'next/cache';
import { ApiError, apiFetch } from '@/lib/api';
import { readToken } from '@/lib/session';
import { serveRoute } from '../../../../test/serve-route';
import { POST as createItem } from '../staff/equipment/route';
import { DELETE as removeItem, PUT as updateItem } from '../staff/equipment/[id]/route';

jest.mock('@/lib/session', () => ({ readToken: jest.fn() }));
jest.mock('@/lib/api', () => ({ ...jest.requireActual('@/lib/api'), apiFetch: jest.fn() }));
jest.mock('next/cache', () => ({ revalidateTag: jest.fn() }));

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
  (revalidateTag as jest.Mock).mockReset();
});

describe('POST /api/staff/equipment', () => {
  const app = serveRoute(createItem);
  const post = () => request(app).post('/api/staff/equipment').set('Host', HOST).set('Origin', ORIGIN);

  it('403 for a student, and the API is not called', async () => {
    mockedToken.mockResolvedValue(token('student'));
    const res = await post().send({ name: 'Tool', category: 'Lab', totalQuantity: 1 });
    expect(res.status).toBe(403);
    expect(mockedApi).not.toHaveBeenCalled();
  });

  it('422 with a readable message before calling the API', async () => {
    mockedToken.mockResolvedValue(token('staff'));
    const res = await post().send({ name: 'X', category: 'Lab', totalQuantity: 1 });
    expect(res.status).toBe(422);
    expect(res.body.message).toBe('Name must be at least 2 characters.');
    expect(mockedApi).not.toHaveBeenCalled();
  });

  it('201 for staff; unknown fields are dropped before the API call', async () => {
    mockedToken.mockResolvedValue(token('staff'));
    mockedApi.mockResolvedValue({ success: true, data: { id: ID, name: 'Tool' } });
    const res = await post().send({ name: 'Tool', category: 'Lab', totalQuantity: 2, isActive: false });
    expect(res.status).toBe(201);
    expect(mockedApi).toHaveBeenCalledWith(
      '/api/equipment',
      expect.objectContaining({ method: 'POST', token: 'staff-token', body: { name: 'Tool', category: 'Lab', totalQuantity: 2 } }),
    );
  });
});

describe('PUT and DELETE /api/staff/equipment/[id]', () => {
  it('PUT passes the API 409 through and does not revalidate', async () => {
    mockedToken.mockResolvedValue(token('staff'));
    mockedApi.mockRejectedValue(
      new ApiError(409, 'QUANTITY_BELOW_ON_LOAN', 'Total quantity cannot be less than the 2 unit(s) currently on loan', 'c1'),
    );
    const res = await request(serveRoute(updateItem, { id: ID }))
      .put(`/api/staff/equipment/${ID}`)
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .send({ totalQuantity: 1 });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('QUANTITY_BELOW_ON_LOAN');
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('PUT 200 refreshes the cached detail page', async () => {
    mockedToken.mockResolvedValue(token('staff'));
    mockedApi.mockResolvedValue({ success: true, data: { id: ID } });
    const res = await request(serveRoute(updateItem, { id: ID }))
      .put(`/api/staff/equipment/${ID}`)
      .set('Host', HOST)
      .set('Origin', ORIGIN)
      .send({ location: 'Lab 3' });
    expect(res.status).toBe(200);
    expect(revalidateTag).toHaveBeenCalledWith(`resource:${ID}`);
  });

  it('DELETE of an item with active loans: the 409 message reaches the browser', async () => {
    mockedToken.mockResolvedValue(token('staff'));
    mockedApi.mockRejectedValue(
      new ApiError(409, 'HAS_ACTIVE_LOANS', 'Cannot deactivate: 1 loan(s) are still pending or confirmed', 'c2'),
    );
    const res = await request(serveRoute(removeItem, { id: ID }))
      .delete(`/api/staff/equipment/${ID}`)
      .set('Host', HOST)
      .set('Origin', ORIGIN);
    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Cannot deactivate: 1 loan(s) are still pending or confirmed');
  });

  it('DELETE 204 for staff; a malformed id is 404 without calling the API', async () => {
    mockedToken.mockResolvedValue(token('staff'));
    mockedApi.mockResolvedValue(null);
    const ok = await request(serveRoute(removeItem, { id: ID }))
      .delete(`/api/staff/equipment/${ID}`)
      .set('Host', HOST)
      .set('Origin', ORIGIN);
    expect(ok.status).toBe(204);
    mockedApi.mockClear();
    const bad = await request(serveRoute(removeItem, { id: 'nope' }))
      .delete('/api/staff/equipment/nope')
      .set('Host', HOST)
      .set('Origin', ORIGIN);
    expect(bad.status).toBe(404);
    expect(mockedApi).not.toHaveBeenCalled();
  });
});
