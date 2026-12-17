import bcrypt from 'bcryptjs';
import type { Request, Response } from 'express';
import type { HydratedDocument } from 'mongoose';
import { User, type IUser, type UserMethods } from '../models/User.js';
import {
  REFRESH_COOKIE_NAME,
  blacklistToken,
  getRefreshCookieOptions,
  hashToken,
  isTokenBlacklisted,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from './tokens.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BCRYPT_ROUNDS = 12;

function toSafeUser(user: HydratedDocument<IUser, UserMethods>) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    wardId: user.wardId?.toString(),
    phone: user.phone,
    avatar: user.avatar,
    isActive: user.isActive,
    lastLogin: user.lastLogin,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

async function issueSessionTokens(
  user: HydratedDocument<IUser, UserMethods>,
  res: Response,
): Promise<string> {
  const userId = user._id.toString();
  const accessToken = signAccessToken({
    sub: userId,
    email: user.email,
    role: user.role,
  });
  const refreshToken = signRefreshToken(userId);

  user.refreshTokenHash = hashToken(refreshToken);
  await user.save();

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());
  return accessToken;
}

export async function register(req: Request, res: Response): Promise<void> {
  try {
    const { name, email, password, phone, wardId, role } = req.body as {
      name?: string;
      email?: string;
      password?: string;
      phone?: string;
      wardId?: string;
      role?: string;
    };

    if (role !== undefined && role !== 'citizen') {
      res.status(403).json({ message: 'Self-registration is restricted to citizens' });
      return;
    }

    if (
      typeof name !== 'string' ||
      !name.trim() ||
      typeof email !== 'string' ||
      !email.trim() ||
      typeof password !== 'string' ||
      !password
    ) {
      res.status(400).json({ message: 'Name, email, and password are required' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(normalizedEmail)) {
      res.status(400).json({ message: 'Invalid email address' });
      return;
    }

    if (password.length < 8) {
      res.status(400).json({ message: 'Password must be at least 8 characters long' });
      return;
    }

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      res.status(409).json({ message: 'An account with this email already exists' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const user = new User({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: 'citizen',
      phone: typeof phone === 'string' ? phone.trim() || undefined : undefined,
      wardId: wardId || undefined,
    });

    const accessToken = await issueSessionTokens(user, res);

    res.status(201).json({
      accessToken,
      user: toSafeUser(user),
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ message: 'Failed to register user' });
  }
}

export async function login(req: Request, res: Response): Promise<void> {
  try {
    const { email, password } = req.body as {
      email?: string;
      password?: string;
    };

    if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
      res.status(400).json({ message: 'Email and password are required' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      res.status(401).json({ message: 'Invalid email or password' });
      return;
    }

    if (!user.isActive) {
      res.status(403).json({ message: 'Account is deactivated' });
      return;
    }

    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      res.status(401).json({ message: 'Invalid email or password' });
      return;
    }

    user.lastLogin = new Date();
    const accessToken = await issueSessionTokens(user, res);

    res.status(200).json({
      accessToken,
      user: toSafeUser(user),
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Failed to log in' });
  }
}

export async function refresh(req: Request, res: Response): Promise<void> {
  const token = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  if (!token) {
    res.status(401).json({ message: 'Refresh token is missing' });
    return;
  }

  if (isTokenBlacklisted(token)) {
    res.status(401).json({ message: 'Refresh token has been revoked' });
    return;
  }

  try {
    const payload = verifyRefreshToken(token);
    const user = await User.findById(payload.sub);

    if (!user || !user.isActive) {
      res.status(401).json({ message: 'Invalid refresh token' });
      return;
    }

    const incomingHash = hashToken(token);
    if (!user.refreshTokenHash || user.refreshTokenHash !== incomingHash) {
      // Possible token reuse: invalidate stored session
      user.refreshTokenHash = undefined;
      await user.save();
      res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
      res.status(401).json({ message: 'Refresh token is no longer valid' });
      return;
    }

    blacklistToken(token);
    const accessToken = await issueSessionTokens(user, res);

    res.status(200).json({ accessToken });
  } catch {
    res.status(401).json({ message: 'Invalid or expired refresh token' });
  }
}

export async function logout(req: Request, res: Response): Promise<void> {
  const token = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;

  if (token) {
    blacklistToken(token);
    try {
      const payload = verifyRefreshToken(token);
      await User.findByIdAndUpdate(payload.sub, { $unset: { refreshTokenHash: 1 } });
    } catch {
      // Token already expired or invalid; blacklisting + clearing cookie is sufficient
    }
  }

  res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
  res.status(200).json({ message: 'Logged out successfully' });
}

export async function me(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ message: 'Authentication required' });
    return;
  }

  try {
    const user = await User.findById(req.user.id);
    if (!user || !user.isActive) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    res.status(200).json({ user: toSafeUser(user) });
  } catch (error) {
    console.error('Get current user error:', error);
    res.status(500).json({ message: 'Failed to fetch current user' });
  }
}
