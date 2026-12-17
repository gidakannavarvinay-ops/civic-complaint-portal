import mongoose from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const wardId = new mongoose.Types.ObjectId();
const officerId = new mongoose.Types.ObjectId();

vi.mock('../models/Ward.js', () => ({
  Ward: {
    findOne: vi.fn((query: { _id?: string; officerId?: string }) => ({
      select: vi.fn(async () =>
        query._id === wardId.toString() && query.officerId === officerId.toString()
          ? { _id: wardId }
          : null,
      ),
    })),
  },
}));

vi.mock('../models/User.js', () => ({
  User: {
    findById: vi.fn((id: string) => ({
      select: vi.fn(async () => (id === officerId.toString() ? { wardId } : null)),
    })),
  },
}));

const { hasPermission, requirePermission } = await import('../middleware/permissions.js');

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('permissions middleware', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('evaluates permission matrix accurately via hasPermission', () => {
    expect(hasPermission('citizen', 'create_complaint')).toBe(true);
    expect(hasPermission('citizen', 'manage_wards')).toBe(false);
    expect(hasPermission('ward_officer', 'update_complaint_status')).toBe(true);
    expect(hasPermission('ward_officer', 'reassign_complaint')).toBe(false);
    expect(hasPermission('admin', 'manage_users')).toBe(true);
  });

  it('returns 401 when unauthenticated and 403 when role is disallowed', async () => {
    const mw = requirePermission('manage_wards');
    const next = vi.fn();

    const resUnauth = createMockRes();
    await mw({} as never, resUnauth as never, next);
    expect(resUnauth.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();

    const resForbidden = createMockRes();
    await mw(
      { user: { id: 'u1', email: 'c@example.com', role: 'citizen' } } as never,
      resForbidden as never,
      next,
    );
    expect(resForbidden.statusCode).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('enforces own-resource and own-ward checks when resource is provided', async () => {
    const citizenMw = requirePermission('view_own_complaints', { ownerId: 'c1' });
    const next = vi.fn();

    const resOtherOwner = createMockRes();
    await citizenMw(
      { user: { id: 'c2', email: 'c2@example.com', role: 'citizen' } } as never,
      resOtherOwner as never,
      next,
    );
    expect(resOtherOwner.statusCode).toBe(403);

    const resSameOwner = createMockRes();
    await citizenMw(
      { user: { id: 'c1', email: 'c1@example.com', role: 'citizen' } } as never,
      resSameOwner as never,
      next,
    );
    expect(next).toHaveBeenCalledTimes(1);

    const officerMw = requirePermission('update_complaint_status', () => ({
      wardId: wardId.toString(),
    }));
    const resOwnWard = createMockRes();
    await officerMw(
      { user: { id: officerId.toString(), email: 'o@example.com', role: 'ward_officer' } } as never,
      resOwnWard as never,
      next,
    );
    expect(next).toHaveBeenCalledTimes(2);

    const otherWardMw = requirePermission('update_complaint_status', {
      wardId: new mongoose.Types.ObjectId().toString(),
    });
    const resWrongWard = createMockRes();
    await otherWardMw(
      { user: { id: 'other-officer', email: 'o2@example.com', role: 'ward_officer' } } as never,
      resWrongWard as never,
      next,
    );
    expect(resWrongWard.statusCode).toBe(403);
  });
});
