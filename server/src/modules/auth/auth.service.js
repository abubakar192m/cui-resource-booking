import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { env } from '../../config/env.js';
import { signAccessToken } from '../../middleware/authenticate.js';
import { RefreshToken, User } from '../../models/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { isObjectId } from '../../utils/ids.js';
import { toUserDto } from '../../utils/serializers.js';
import { logActivity } from '../activity/activity.service.js';

const BCRYPT_COST = 10;

const hashToken = (raw) =>
  crypto.createHmac('sha256', env.jwtRefreshSecret).update(raw).digest('hex');

const refreshExpiry = () => new Date(Date.now() + env.refreshTokenTtlDays * 24 * 60 * 60 * 1000);

async function issueTokens(user) {
  const refreshToken = crypto.randomBytes(64).toString('hex');
  await RefreshToken.create({
    tokenHash: hashToken(refreshToken),
    user: user._id,
    expiresAt: refreshExpiry(),
  });
  const id = String(user._id);
  return {
    accessToken: signAccessToken({ id, role: user.role }),
    refreshToken,
    user: toUserDto(user),
  };
}

export async function register({ name, email, password }) {
  if (env.allowedEmailDomain && !email.endsWith(env.allowedEmailDomain)) {
    throw new ApiError(
      400,
      'EMAIL_DOMAIN_NOT_ALLOWED',
      `Email must end with ${env.allowedEmailDomain}`,
    );
  }
  if (await User.exists({ email })) {
    throw ApiError.conflict('EMAIL_TAKEN', 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  // The unique index still catches two registrations racing past the check above.
  const user = await User.create({ name, email, passwordHash, role: 'STUDENT' }).catch((err) => {
    if (err.code === 11000) {
      throw ApiError.conflict('EMAIL_TAKEN', 'An account with this email already exists');
    }
    throw err;
  });
  await logActivity({
    actorId: user._id,
    action: 'USER_REGISTERED',
    entity: 'User',
    entityId: user._id,
    meta: { name: user.name },
  });
  return issueTokens(user);
}

export async function login({ username, email, password }) {
  const identifier = username ?? email;
  const user = await User.findOne({ $or: [{ username: identifier }, { email: identifier }] }).lean();
  const valid = user && (await bcrypt.compare(password, user.passwordHash));
  if (!valid) throw ApiError.unauthorized('Invalid username or password', 'INVALID_CREDENTIALS');
  return issueTokens(user);
}

export async function refresh(rawToken) {
  if (!rawToken) throw ApiError.unauthorized('No refresh token', 'NO_REFRESH_TOKEN');
  // Revoking in the same atomic update that finds the token means it can be used once only.
  const stored = await RefreshToken.findOneAndUpdate(
    { tokenHash: hashToken(rawToken), revokedAt: null, expiresAt: { $gt: new Date() } },
    { $set: { revokedAt: new Date() } },
  ).lean();
  const user = stored && (await User.findById(stored.user).lean());
  if (!user) {
    throw ApiError.unauthorized('Session expired, please sign in again', 'INVALID_REFRESH_TOKEN');
  }
  return issueTokens(user);
}

export async function logout(rawToken) {
  if (!rawToken) return;
  await RefreshToken.updateMany(
    { tokenHash: hashToken(rawToken), revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
}

export async function me(userId) {
  const user = isObjectId(userId) ? await User.findById(userId).lean() : null;
  if (!user) throw ApiError.unauthorized('User no longer exists');
  return toUserDto(user);
}
