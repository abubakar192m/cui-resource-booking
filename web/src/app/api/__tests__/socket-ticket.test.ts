/**
 * @jest-environment node
 */
import request from 'supertest';
import { apiFetch } from '@/lib/api';
import { readToken } from '@/lib/session';
import { serveRoute } from '../../../../test/serve-route';
import { POST as socketTicket } from '../socket-ticket/route';

jest.mock('@/lib/session', () => ({ readToken: jest.fn() }));
jest.mock('@/lib/api', () => ({ ...jest.requireActual('@/lib/api'), apiFetch: jest.fn() }));

const mockedToken = readToken as jest.MockedFunction<typeof readToken>;
const mockedApi = apiFetch as jest.MockedFunction<typeof apiFetch>;
const HOST = '127.0.0.1';
const ORIGIN = `http://${HOST}`;

beforeEach(() => {
  mockedToken.mockReset();
  mockedApi.mockReset();
});

describe('POST /api/socket-ticket', () => {
  const app = serveRoute(socketTicket);

  it('refuses a request from another site', async () => {
    const res = await request(app).post('/api/socket-ticket').set('Origin', 'https://evil.example');
    expect(res.status).toBe(403);
    expect(mockedApi).not.toHaveBeenCalled();
  });

  it('signed in: asks the API with the session token and returns only the ticket', async () => {
    mockedToken.mockResolvedValue({ id: 'u1', role: 'student', accessToken: 'student-token' } as never);
    mockedApi.mockResolvedValue({ success: true, ticket: 't-123', expiresIn: 60 });
    const res = await request(app).post('/api/socket-ticket').set('Host', HOST).set('Origin', ORIGIN);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ticket: 't-123', expiresIn: 60 });
    expect(JSON.stringify(res.body)).not.toContain('student-token');
    expect(mockedApi).toHaveBeenCalledWith(
      '/api/v1/socket-ticket',
      expect.objectContaining({ method: 'POST', token: 'student-token' }),
    );
  });

  it('signed out: asks for a guest ticket (no token sent)', async () => {
    mockedToken.mockResolvedValue(null);
    mockedApi.mockResolvedValue({ success: true, ticket: 'guest', expiresIn: 60 });
    const res = await request(app).post('/api/socket-ticket').set('Host', HOST).set('Origin', ORIGIN);
    expect(res.status).toBe(200);
    expect(mockedApi).toHaveBeenCalledWith('/api/v1/socket-ticket', expect.objectContaining({ token: undefined }));
  });
});
