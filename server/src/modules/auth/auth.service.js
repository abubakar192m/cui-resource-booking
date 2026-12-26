import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { env } from '../../config/env.js';
import { prisma, TX_OPTIONS } from '../../config/prisma.js';
import { signAccessToken } from '../../middleware/authenticate.js';
import { ApiError } from '../../utils/ApiError.js';
import { toUserDto } from '../../utils/serializers.js';
import { logActivity } from '../activity/activity.service.js';

const BCRYPT_COST = 10;

const hashToken = (raw) =>
  crypto.createHmac('sha256', env.jwtRefreshSecret).update(raw).digest('hex');

const refreshExpiry = () => new Date(Date.now() + env.refreshTokenTtlDays * 24 * 60 * 60 * 1000);

async function issueTokens(user, db = prisma) {
  const refreshToken = crypto.randomBytes(64).toString('hex');
  await db.refreshToken.create({
    data: { tokenHash: hashToken(refreshToken), userId: user.id, expiresAt: refreshExpiry() },
  });
  return { accessToken: signAccessToken(user), refreshToken, user: toUserDto(user) };
}

export async function register({ name, email, password }) {
  if (env.allowedEmailDomain && !email.endsWith(env.allowedEmailDomain)) {
    throw new ApiError(
      400,
      'EMAIL_DOMAIN_NOT_ALLOWED',
      `Email must end with ${env.allowedEmailDomain}`,
    );
  }
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw ApiError.conflict('EMAIL_TAKEN', 'An account with this email already exists');

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({ data: { name, email, passwordHash, role: 'STUDENT' } });
    await logActivity(tx, {
      actorId: user.id,
      action: 'USER_REGISTERED',
      entity: 'User',
      entityId: user.id,
      meta: { name: user.name },
    });
    return issueTokens(user, tx);
  }, TX_OPTIONS);
}

export async function login({ email, password }) {
  const user = await prisma.user.findUnique({ where: { email } });
  const valid = user && (await bcrypt.compare(password, user.passwordHash));
  if (!valid) throw ApiError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  return issueTokens(user);
}

export async function refresh(rawToken) {
  if (!rawToken) throw ApiError.unauthorized('No refresh token', 'NO_REFRESH_TOKEN');
  const tokenHash = hashToken(rawToken);

  return prisma.$transaction(async (tx) => {
    const stored = await tx.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw ApiError.unauthorized('Session expired, please sign in again', 'INVALID_REFRESH_TOKEN');
    }
    const { count } = await tx.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (count === 0) {
      throw ApiError.unauthorized('Session expired, please sign in again', 'INVALID_REFRESH_TOKEN');
    }
    return issueTokens(stored.user, tx);
  }, TX_OPTIONS);
}

export async function logout(rawToken) {
  if (!rawToken) return;
  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashToken(rawToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function me(userId) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw ApiError.unauthorized('User no longer exists');
  return toUserDto(user);
}
