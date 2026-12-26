import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { app, bearer, loginAs, prisma, resetDatabase, teardown } from './helpers.js';

const refreshCookie = (res) =>
  (res.headers['set-cookie'] || []).find((c) => c.startsWith('rt='))?.split(';')[0];

describe('auth', () => {
  beforeAll(resetDatabase);
  afterAll(teardown);

  it('#1 register ignores a role field and always creates a student', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Sneaky User',
      email: 'sneaky@cui.edu.pk',
      password: 'Password123!',
      role: 'ADMIN',
    });
    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('student');
    const stored = await prisma.user.findUnique({ where: { email: 'sneaky@cui.edu.pk' } });
    expect(stored.role).toBe('STUDENT');
  });

  it('rejects a duplicate email with 409 EMAIL_TAKEN', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Again', email: 'sneaky@cui.edu.pk', password: 'Password123!' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('EMAIL_TAKEN');
  });

  it('rejects short passwords with 400', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Shorty', email: 'short@cui.edu.pk', password: 'abc' });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ success: false, code: 'VALIDATION_ERROR' });
  });

  it('login returns an access token and sets an HttpOnly refresh cookie', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'student@cui.edu.pk', password: 'Password123!' });
    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.user).toMatchObject({ email: 'student@cui.edu.pk', role: 'student' });
    const cookie = res.headers['set-cookie'].find((c) => c.startsWith('rt='));
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\/api\/auth/);
  });

  it('wrong password returns 401', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'student@cui.edu.pk', password: 'wrong-password' });
    expect(res.status).toBe(401);
  });

  it('refresh rotates the token; the old one stops working', async () => {
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'staff@cui.edu.pk', password: 'Password123!' });
    const first = refreshCookie(login);

    const refreshed = await request(app).post('/api/auth/refresh').set('Cookie', first);
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data.accessToken).toBeTruthy();
    const second = refreshCookie(refreshed);
    expect(second).not.toBe(first);

    const reuse = await request(app).post('/api/auth/refresh').set('Cookie', first);
    expect(reuse.status).toBe(401);

    const logout = await request(app).post('/api/auth/logout').set('Cookie', second);
    expect(logout.status).toBe(204);
    const afterLogout = await request(app).post('/api/auth/refresh').set('Cookie', second);
    expect(afterLogout.status).toBe(401);
  });

  it('GET /auth/me requires a token', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    const token = await loginAs('student');
    const res = await request(app).get('/api/auth/me').set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe('student@cui.edu.pk');
  });

  it('#18 student PATCH /loans/:id/confirm returns 403', async () => {
    const token = await loginAs('student');
    const loan = await prisma.loan.findFirst({ where: { status: 'PENDING' } });
    const res = await request(app).patch(`/api/loans/${loan.id}/confirm`).set(bearer(token));
    expect(res.status).toBe(403);
  });

  it('#20 student GET /loans returns 403', async () => {
    const token = await loginAs('student');
    const res = await request(app).get('/api/loans').set(bearer(token));
    expect(res.status).toBe(403);
  });

  it('admin-only endpoints reject staff, and an admin cannot change their own role', async () => {
    const staff = await loginAs('staff');
    expect((await request(app).get('/api/users').set(bearer(staff))).status).toBe(403);

    const admin = await loginAs('admin');
    const me = await request(app).get('/api/auth/me').set(bearer(admin));
    const res = await request(app)
      .patch(`/api/users/${me.body.data.id}/role`)
      .set(bearer(admin))
      .send({ role: 'student' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('CANNOT_CHANGE_OWN_ROLE');
  });
});
