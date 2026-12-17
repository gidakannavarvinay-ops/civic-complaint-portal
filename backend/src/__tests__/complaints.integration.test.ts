import fs from 'node:fs';
import mongoose from 'mongoose';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signAccessToken } from '../auth/tokens.js';

const VALID_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
);

const citizenId = new mongoose.Types.ObjectId();
const officerId = new mongoose.Types.ObjectId();
const adminId = new mongoose.Types.ObjectId();
const wardId = new mongoose.Types.ObjectId();

const complaintsStore: Array<Record<string, unknown>> = [];
const wardsStore = [
  {
    _id: wardId,
    number: 'W-10',
    name: 'South Ward',
    officerId,
    boundaries: {
      type: 'Polygon' as const,
      coordinates: [
        [
          [77.5, 12.9],
          [77.7, 12.9],
          [77.7, 13.1],
          [77.5, 13.1],
          [77.5, 12.9],
        ],
      ],
    },
  },
];
const usersStore = [
  {
    _id: citizenId,
    name: 'Citizen User',
    email: 'citizen@example.com',
    role: 'citizen',
    isActive: true,
  },
  {
    _id: officerId,
    name: 'Officer User',
    email: 'officer@example.com',
    role: 'ward_officer',
    isActive: true,
  },
  { _id: adminId, name: 'Admin User', email: 'admin@example.com', role: 'admin', isActive: true },
];

function wrapDoc(doc: Record<string, unknown>) {
  return {
    ...doc,
    populate: vi.fn(async () => doc),
    save: vi.fn(async () => doc),
  };
}

vi.mock('../models/User.js', () => ({
  User: {
    findById: vi.fn((id: string) => {
      const user = usersStore.find((u) => u._id.toString() === id.toString()) ?? null;
      return Object.assign(Promise.resolve(user), {
        select: vi.fn(async () => user),
      });
    }),
    find: vi.fn(() => ({
      select: vi.fn(async () => usersStore.filter((u) => u.role === 'admin')),
    })),
  },
}));

vi.mock('../models/Ward.js', () => ({
  Ward: {
    findOne: vi.fn((query: Record<string, unknown>) => {
      const match = query._id
        ? (wardsStore.find((w) => w._id.toString() === String(query._id)) ?? null)
        : wardsStore[0];
      return Object.assign(Promise.resolve(match), {
        select: vi.fn(async () => match),
      });
    }),
    find: vi.fn(() => ({
      select: vi.fn(async () => wardsStore),
      populate: vi.fn(() => ({
        sort: vi.fn(async () => wardsStore),
      })),
    })),
  },
}));

vi.mock('../models/Complaint.js', () => ({
  Complaint: {
    create: vi.fn(async (data: Record<string, unknown>) => {
      const created = wrapDoc({
        _id: new mongoose.Types.ObjectId(),
        createdAt: new Date(),
        updatedAt: new Date(),
        ...data,
      });
      complaintsStore.push(created);
      return created;
    }),
    findById: vi.fn((id: string) => {
      const found = complaintsStore.find((c) => String(c._id) === String(id)) ?? null;
      const chain = {
        populate: vi.fn(() => chain),
        then: (resolve: (val: unknown) => void) => resolve(found),
      };
      return chain;
    }),
    aggregate: vi.fn(async () => [{ overview: [{ totalComplaints: complaintsStore.length }] }]),
  },
}));

vi.mock('../models/Notification.js', () => ({
  Notification: {
    create: vi.fn(async (data: Record<string, unknown>) => data),
  },
}));

vi.mock('../services/notification.service.js', () => ({
  createInAppNotification: vi.fn().mockResolvedValue({}),
  notifyAdminsOfEscalation: vi.fn().mockResolvedValue(undefined),
  sendStatusChangeEmail: vi.fn().mockResolvedValue(null),
}));

const { app } = await import('../app.js');

describe('Complaints CRUD, permissions, and photo upload integration', () => {
  const citizenToken = signAccessToken({
    sub: citizenId.toString(),
    email: 'citizen@example.com',
    role: 'citizen',
  });
  const officerToken = signAccessToken({
    sub: officerId.toString(),
    email: 'officer@example.com',
    role: 'ward_officer',
  });
  const adminToken = signAccessToken({
    sub: adminId.toString(),
    email: 'admin@example.com',
    role: 'admin',
  });

  beforeEach(() => {
    complaintsStore.length = 0;
  });

  it('enforces role permissions on protected endpoints', async () => {
    const unauth = await request(app).get('/api/complaints');
    expect(unauth.status).toBe(401);

    const citizenWards = await request(app)
      .get('/api/wards')
      .set('Authorization', `Bearer ${citizenToken}`);
    expect(citizenWards.status).toBe(403);

    const officerAdminUsers = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${officerToken}`);
    expect(officerAdminUsers.status).toBe(403);

    const adminAnalytics = await request(app)
      .get('/api/admin/analytics')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminAnalytics.status).toBe(200);
  });

  it('validates photo magic bytes and completes complaint CRUD lifecycle', async () => {
    const invalidUpload = await request(app)
      .post('/api/complaints')
      .set('Authorization', `Bearer ${citizenToken}`)
      .field('title', 'Invalid Photo Test')
      .field('description', 'Should fail magic-byte validation')
      .field('category', 'pothole')
      .field('priority', 'high')
      .field('address', '123 Test St')
      .field('location', JSON.stringify({ type: 'Point', coordinates: [77.6, 13.0] }))
      .attach('photos', Buffer.from('not-a-real-png-file-at-all'), {
        filename: 'fake.png',
        contentType: 'image/png',
      });
    expect(invalidUpload.status).toBe(400);

    const createRes = await request(app)
      .post('/api/complaints')
      .set('Authorization', `Bearer ${citizenToken}`)
      .field('title', 'Water Pipe Leak')
      .field('description', 'Major leak on main road')
      .field('category', 'water')
      .field('priority', 'critical')
      .field('address', '456 Main Rd')
      .field('location', JSON.stringify({ type: 'Point', coordinates: [77.6, 13.0] }))
      .attach('photos', VALID_PNG_BUFFER, {
        filename: 'leak.png',
        contentType: 'image/png',
      });

    expect(createRes.status).toBe(201);
    const complaintId = createRes.body.complaint._id as string;
    const photoUrl = createRes.body.complaint.photos[0] as string;
    expect(photoUrl).toMatch(/^\/uploads\/.+\.png$/);

    // Clean up local test upload file
    const uploadedPath = `${process.cwd()}${photoUrl}`;
    if (fs.existsSync(uploadedPath)) {
      fs.unlinkSync(uploadedPath);
    }

    const detailRes = await request(app)
      .get(`/api/complaints/${complaintId}`)
      .set('Authorization', `Bearer ${citizenToken}`);
    expect(detailRes.status).toBe(200);

    const statusRes = await request(app)
      .put(`/api/complaints/${complaintId}/status`)
      .set('Authorization', `Bearer ${officerToken}`)
      .send({ status: 'resolved', comment: 'Pipe repaired' });
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.complaint.status).toBe('resolved');

    const assignRes = await request(app)
      .post(`/api/complaints/${complaintId}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ officerId: officerId.toString() });
    expect(assignRes.status).toBe(200);
  });
});
