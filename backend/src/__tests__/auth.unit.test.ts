import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface MockUserRecord {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  role: 'citizen' | 'ward_officer' | 'admin';
  isActive: boolean;
  lastLogin?: Date;
  refreshTokenHash?: string;
  createdAt: Date;
  updatedAt: Date;
  comparePassword: (candidate: string) => Promise<boolean>;
  save: () => Promise<MockUserRecord>;
}

const usersStore: MockUserRecord[] = [];

function createMockUser(data: Partial<MockUserRecord>): MockUserRecord {
  const record: MockUserRecord = {
    _id: data._id ?? new mongoose.Types.ObjectId(),
    name: data.name ?? '',
    email: (data.email ?? '').toLowerCase(),
    passwordHash: data.passwordHash ?? '',
    role: data.role ?? 'citizen',
    isActive: data.isActive ?? true,
    lastLogin: data.lastLogin,
    refreshTokenHash: data.refreshTokenHash,
    createdAt: data.createdAt ?? new Date(),
    updatedAt: data.updatedAt ?? new Date(),
    comparePassword(candidate: string) {
      return bcrypt.compare(candidate, this.passwordHash);
    },
    async save() {
      this.updatedAt = new Date();
      const idx = usersStore.findIndex((u) => u._id.equals(this._id));
      if (idx >= 0) {
        usersStore[idx] = this;
      } else {
        usersStore.push(this);
      }
      return this;
    },
  };
  return record;
}

const UserMock = vi.fn(function (data: Partial<MockUserRecord>) {
  return createMockUser(data);
});
Object.assign(UserMock, {
  findOne: vi.fn(
    async (query: { email?: string }) =>
      usersStore.find((u) => (query.email ? u.email === query.email : true)) ?? null,
  ),
  findById: vi.fn(
    async (id: string) => usersStore.find((u) => u._id.toString() === id.toString()) ?? null,
  ),
  findByIdAndUpdate: vi.fn(
    async (id: string, update: { $unset?: { refreshTokenHash?: number } }) => {
      const user = usersStore.find((u) => u._id.toString() === id.toString()) ?? null;
      if (user && update.$unset?.refreshTokenHash) {
        user.refreshTokenHash = undefined;
      }
      return user;
    },
  ),
});

vi.mock('../models/User.js', () => ({ User: UserMock }));
vi.mock('../models/Ward.js', () => ({ Ward: {} }));
vi.mock('../models/Complaint.js', () => ({ Complaint: {} }));
vi.mock('../models/Notification.js', () => ({ Notification: {} }));

const { app } = await import('../app.js');

describe('Auth service & endpoints', () => {
  beforeEach(() => {
    usersStore.length = 0;
  });

  it('registers a citizen, hashes password, and sets httpOnly refresh cookie', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Alice Citizen',
      email: 'alice@example.com',
      password: 'Password123!',
    });

    expect(res.status).toBe(201);
    expect(res.body.accessToken).toBeTypeOf('string');
    expect(res.body.user.email).toBe('alice@example.com');
    expect(res.body.user.role).toBe('citizen');
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.headers['set-cookie']?.[0]).toContain('refreshToken=');
    expect(res.headers['set-cookie']?.[0]).toContain('HttpOnly');

    expect(usersStore).toHaveLength(1);
    expect(usersStore[0]?.passwordHash).not.toBe('Password123!');
    expect(usersStore[0]?.refreshTokenHash).toBeTypeOf('string');
  });

  it('rejects duplicate email and non-citizen self-registration', async () => {
    const roleRes = await request(app).post('/api/auth/register').send({
      name: 'Bob Admin',
      email: 'bob@example.com',
      password: 'Password123!',
      role: 'admin',
    });
    expect(roleRes.status).toBe(403);

    await request(app).post('/api/auth/register').send({
      name: 'Alice Citizen',
      email: 'alice@example.com',
      password: 'Password123!',
    });

    const dupRes = await request(app).post('/api/auth/register').send({
      name: 'Alice Two',
      email: 'alice@example.com',
      password: 'Password123!',
    });
    expect(dupRes.status).toBe(409);
  });

  it('logs in with valid credentials and rejects invalid password', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Alice Citizen',
      email: 'alice@example.com',
      password: 'Password123!',
    });

    const badRes = await request(app).post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'WrongPassword!',
    });
    expect(badRes.status).toBe(401);

    const goodRes = await request(app).post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'Password123!',
    });
    expect(goodRes.status).toBe(200);
    expect(goodRes.body.accessToken).toBeTypeOf('string');
    expect(goodRes.body.user.passwordHash).toBeUndefined();
  });

  it('rotates refresh token, returns /auth/me, and blacklists on logout', async () => {
    const agent = request.agent(app);

    const regRes = await agent.post('/api/auth/register').send({
      name: 'Charlie Citizen',
      email: 'charlie@example.com',
      password: 'Password123!',
    });
    const accessToken = regRes.body.accessToken as string;

    const meRes = await agent.get('/api/auth/me').set('Authorization', `Bearer ${accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('charlie@example.com');

    const unauthMe = await request(app).get('/api/auth/me');
    expect(unauthMe.status).toBe(401);

    const refreshRes = await agent.post('/api/auth/refresh');
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.accessToken).toBeTypeOf('string');

    const logoutRes = await agent.post('/api/auth/logout');
    expect(logoutRes.status).toBe(200);

    const afterLogoutRefresh = await agent.post('/api/auth/refresh');
    expect(afterLogoutRefresh.status).toBe(401);
  });

  it('rejects an access token immediately after the account is deactivated', async () => {
    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Deactivated Citizen',
      email: 'deactivated@example.com',
      password: 'Password123!',
    });
    const accessToken = regRes.body.accessToken as string;
    usersStore[0]!.isActive = false;

    const response = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(response.status).toBe(401);
  });
});
