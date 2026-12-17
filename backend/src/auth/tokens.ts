import crypto from 'node:crypto';
import type { CookieOptions } from 'express';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env.js';
import type { UserRole } from '../models/User.js';

export const REFRESH_COOKIE_NAME = 'refreshToken';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
}

export interface RefreshTokenPayload {
  sub: string;
  jti: string;
  exp?: number;
}

/**
 * In-memory blacklist of hashed refresh tokens (stores expiration epoch ms).
 * Combined with clearing `User.refreshTokenHash` in MongoDB on logout/rotation.
 */
const tokenBlacklist = new Map<string, number>();

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function blacklistToken(token: string): void {
  const tokenHash = hashToken(token);
  const decoded = jwt.decode(token) as RefreshTokenPayload | null;
  const expiresAtMs = decoded?.exp ? decoded.exp * 1000 : Date.now() + 7 * 24 * 60 * 60 * 1000;
  tokenBlacklist.set(tokenHash, expiresAtMs);

  // Opportunistic cleanup of expired entries
  const now = Date.now();
  for (const [hash, exp] of tokenBlacklist.entries()) {
    if (exp <= now) {
      tokenBlacklist.delete(hash);
    }
  }
}

export function isTokenBlacklisted(token: string): boolean {
  const tokenHash = hashToken(token);
  const exp = tokenBlacklist.get(tokenHash);
  if (exp === undefined) {
    return false;
  }
  if (exp <= Date.now()) {
    tokenBlacklist.delete(tokenHash);
    return false;
  }
  return true;
}

export function signAccessToken(payload: AccessTokenPayload): string {
  const options: SignOptions = {
    expiresIn: env.jwtAccessExpiresIn as SignOptions['expiresIn'],
  };
  return jwt.sign(payload, env.jwtSecret, options);
}

export function signRefreshToken(userId: string): string {
  const payload: RefreshTokenPayload = {
    sub: userId,
    jti: crypto.randomUUID(),
  };
  const options: SignOptions = {
    expiresIn: env.jwtRefreshExpiresIn as SignOptions['expiresIn'],
  };
  return jwt.sign(payload, env.jwtRefreshSecret, options);
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  return jwt.verify(token, env.jwtSecret) as AccessTokenPayload;
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  return jwt.verify(token, env.jwtRefreshSecret) as RefreshTokenPayload;
}

export function getRefreshCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: env.nodeEnv === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    path: '/api/auth',
  };
}
