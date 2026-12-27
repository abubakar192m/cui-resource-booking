/**
 * @jest-environment node
 */
import request from 'supertest';
import { serveRoute } from '../../../../test/serve-route';
import { GET } from '../health/route';

const app = serveRoute(GET);
const realFetch = global.fetch;
const fetchMock = jest.fn();

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
});
afterAll(() => {
  global.fetch = realFetch;
});

describe('GET /api/health', () => {
  it('200 healthy when the API answers', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 200 }));
    const res = await request(app).get('/api/health').set('x-correlation-id', 'exam-28');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      status: 'healthy',
      uptime: expect.any(Number),
      timestamp: expect.any(String),
      dependencies: { api: 'up' },
    });
    expect(res.headers['x-correlation-id']).toBe('exam-28');
    // The id goes on to the API, and the check cannot hang.
    const [, init] = fetchMock.mock.calls[0];
    expect(init.headers['x-correlation-id']).toBe('exam-28');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init.cache).toBe('no-store');
  });

  it.each([
    ['unreachable', () => fetchMock.mockRejectedValue(new TypeError('fetch failed'))],
    ['timed out', () => fetchMock.mockRejectedValue(new DOMException('timeout', 'TimeoutError'))],
    ['answering 5xx', () => fetchMock.mockResolvedValue(new Response('{}', { status: 503 }))],
  ])('503 unhealthy when the API is %s, with no internals in the body', async (_name, arrange) => {
    arrange();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ status: 'unhealthy', dependencies: { api: 'down' } });
    expect(JSON.stringify(res.body)).not.toMatch(/localhost|http|fetch failed|timeout/i);
  });
});
