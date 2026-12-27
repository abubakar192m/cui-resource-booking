import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from '@jest/globals';
import { app, bearer, db, loginAs, resetDatabase, teardown } from './helpers.js';

const scrape = async () => (await request(app).get('/metrics').expect(200)).text;

// The value of one sample line, e.g. value(text, 'loan_requests_total{outcome="created"') -> 2
const value = (text, prefix) => {
  const line = text.split('\n').find((l) => l.startsWith(prefix));
  return line ? Number(line.split(' ').pop()) : 0;
};

describe('GET /metrics (Prometheus)', () => {
  beforeAll(resetDatabase);
  afterAll(teardown);
  afterEach(() => {
    delete process.env.METRICS_TOKEN;
  });

  it('serves the Prometheus text format with default process metrics', async () => {
    const res = await request(app).get('/metrics').expect(200);
    expect(res.headers['content-type']).toMatch(/^text\/plain/);
    expect(res.text).toContain('process_cpu_user_seconds_total');
    expect(res.text).toContain('# TYPE http_requests_total counter');
  });

  it('counts requests by route pattern (not by raw id) and status', async () => {
    const eq = await db.equipment({ name: 'Arduino Uno Kit' });
    const before = await scrape();
    const key = 'http_requests_total{method="GET",route="/api/v1/resources/:id",status="200"';
    await request(app).get(`/api/v1/resources/${eq.id}`).expect(200);
    await request(app).get(`/api/v1/resources/${eq.id}`).expect(200);
    const after = await scrape();
    expect(value(after, key) - value(before, key)).toBe(2);
    expect(after).not.toContain(eq.id);
    expect(after).toMatch(/^http_request_duration_seconds_count\{[^}]*method="GET",route="\/api\/v1\/resources\/:id"\} \d+/m);
  });

  it('counts created loans and "Not enough units left" refusals', async () => {
    const token = await loginAs('student2');
    const camera = await db.equipment({ name: 'Thermal Camera' });
    const pi = await db.equipment({ name: 'Raspberry Pi 4' });
    const before = await scrape();
    await request(app).post('/api/v1/bookings').set(bearer(token)).send({ resourceId: camera.id }).expect(409);
    await request(app).post('/api/v1/bookings').set(bearer(token)).send({ resourceId: pi.id }).expect(201);
    const after = await scrape();
    const diff = (k) => value(after, k) - value(before, k);
    expect(diff('loan_requests_total{outcome="not_enough_units"')).toBe(1);
    expect(diff('loan_requests_total{outcome="created"')).toBe(1);
    // The refused request keeps its full route label (Express resets baseUrl on errors).
    expect(diff('http_requests_total{method="POST",route="/api/v1/bookings",status="409"')).toBe(1);
  });

  it('a route with aliases is labelled with the alias that was called', async () => {
    const token = await loginAs('student');
    await request(app).get('/api/loans/my').set(bearer(token)).expect(200);
    await request(app).get('/api/loans/me').set(bearer(token)).expect(200);
    const text = await scrape();
    expect(text).toContain('route="/api/loans/my",status="200"');
    expect(text).toContain('route="/api/loans/me",status="200"');
  });

  it('with METRICS_TOKEN set, a Bearer token is required', async () => {
    process.env.METRICS_TOKEN = 'scrape-secret-for-test';
    await request(app).get('/metrics').expect(401);
    await request(app).get('/metrics').set(bearer('scrape-secret-for-test')).expect(200);
  });
});
