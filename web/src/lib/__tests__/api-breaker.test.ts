/**
 * @jest-environment node
 */
type ApiModule = typeof import('@/lib/api');

const fetchMock = jest.fn();
const notFound = () =>
  Promise.resolve(
    new Response(JSON.stringify({ message: 'Equipment not found', code: 'NOT_FOUND' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
const ok = () => Promise.resolve(new Response(JSON.stringify({ data: [] }), { status: 200 }));
const refused = () => Promise.reject(new TypeError('fetch failed'));

// A fresh module (and so a fresh breaker) per test, with a short reset time.
function loadApi(): ApiModule {
  process.env.API_BREAKER_RESET_MS = '300';
  let mod!: ApiModule;
  jest.isolateModules(() => {
    mod = jest.requireActual('@/lib/api');
  });
  return mod;
}

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
});

describe('API circuit breaker', () => {
  it('4xx answers never open it: every call still reaches the API', async () => {
    const api = loadApi();
    fetchMock.mockImplementation(notFound);
    for (let i = 0; i < 12; i += 1) {
      await expect(api.apiFetch('/api/v1/resources/x')).rejects.toMatchObject({ status: 404 });
    }
    expect(fetchMock).toHaveBeenCalledTimes(12);
    expect(api.apiBreakerState()).toBe('closed');
  });

  it('opens after repeated failures, fails fast, then closes after a good trial call', async () => {
    const api = loadApi();
    fetchMock.mockImplementation(refused);
    for (let i = 0; i < 5; i += 1) {
      await expect(api.apiFetch('/api/v1/resources')).rejects.toBeInstanceOf(api.ApiUnreachableError);
    }
    expect(api.apiBreakerState()).toBe('open');

    // Open: the API is not called at all, and the error is the same "not responding" one.
    fetchMock.mockClear();
    await expect(api.apiFetch('/api/v1/resources', { correlationId: 'exam-28' })).rejects.toMatchObject({
      name: 'ApiUnreachableError',
      correlationId: 'exam-28',
    });
    expect(fetchMock).not.toHaveBeenCalled();

    await new Promise((r) => setTimeout(r, 350));
    expect(api.apiBreakerState()).toBe('half-open');
    fetchMock.mockImplementation(ok);
    await expect(api.apiFetch('/api/v1/resources')).resolves.toEqual({ data: [] });
    expect(api.apiBreakerState()).toBe('closed');
  });

  it('5xx answers count as failures', async () => {
    const api = loadApi();
    fetchMock.mockImplementation(() => Promise.resolve(new Response('{}', { status: 503 })));
    for (let i = 0; i < 5; i += 1) {
      await expect(api.apiFetch('/api/v1/resources')).rejects.toMatchObject({ status: 503 });
    }
    expect(api.apiBreakerState()).toBe('open');
  });
});
