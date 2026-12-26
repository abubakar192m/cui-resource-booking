import { env } from '../../config/env.js';
import { ok } from '../../utils/serializers.js';
import * as authService from './auth.service.js';

const COOKIE_NAME = 'rt';

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: env.isProd,
  path: '/api/auth',
});

const setRefreshCookie = (res, token) =>
  res.cookie(COOKIE_NAME, token, {
    ...cookieOptions(),
    maxAge: env.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
  });

const sendSession = (res, { accessToken, refreshToken, user }, status = 200) => {
  setRefreshCookie(res, refreshToken);
  ok(res, { accessToken, user }, { status });
};

export async function register(req, res) {
  sendSession(res, await authService.register(req.body), 201);
}

export async function login(req, res) {
  sendSession(res, await authService.login(req.body));
}

export async function refresh(req, res) {
  try {
    sendSession(res, await authService.refresh(req.cookies?.[COOKIE_NAME]));
  } catch (err) {
    res.clearCookie(COOKIE_NAME, cookieOptions());
    throw err;
  }
}

export async function logout(req, res) {
  await authService.logout(req.cookies?.[COOKIE_NAME]);
  res.clearCookie(COOKIE_NAME, cookieOptions());
  res.status(204).end();
}

export async function me(req, res) {
  ok(res, await authService.me(req.user.id));
}
