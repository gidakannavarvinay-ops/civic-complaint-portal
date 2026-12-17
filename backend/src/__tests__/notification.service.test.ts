import mongoose from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const sendMailMock = vi.fn().mockResolvedValue({ messageId: 'test-msg-id' });
const notificationsStore: Array<Record<string, unknown>> = [];
const usersStore: Array<{
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
}> = [];

vi.mock('nodemailer', () => ({
  default: {
    createTestAccount: vi.fn().mockResolvedValue({
      user: 'ethereal-user',
      pass: 'ethereal-pass',
      smtp: { host: 'smtp.ethereal.email', port: 587, secure: false },
    }),
    createTransport: vi.fn(() => ({
      sendMail: sendMailMock,
    })),
    getTestMessageUrl: vi.fn(() => 'https://ethereal.email/message/mock'),
  },
}));

vi.mock('../models/User.js', () => ({
  User: {
    findById: vi.fn((id: mongoose.Types.ObjectId) => ({
      select: vi.fn(async () => usersStore.find((u) => u._id.toString() === id.toString()) ?? null),
    })),
    find: vi.fn((query: { role?: string; isActive?: boolean }) => ({
      select: vi.fn(async () =>
        usersStore.filter(
          (u) =>
            (!query.role || u.role === query.role) &&
            (query.isActive === undefined || u.isActive === query.isActive),
        ),
      ),
    })),
  },
}));

vi.mock('../models/Notification.js', () => ({
  Notification: {
    create: vi.fn(async (doc: Record<string, unknown>) => {
      const created = { _id: new mongoose.Types.ObjectId(), read: false, ...doc };
      notificationsStore.push(created);
      return created;
    }),
  },
}));

describe('notification.service', () => {
  beforeEach(() => {
    notificationsStore.length = 0;
    usersStore.length = 0;
    sendMailMock.mockClear();
  });

  it('sends status change email with complaint title, status, and dashboard link', async () => {
    const { sendStatusChangeEmail } = await import('../services/notification.service.js');

    const citizenId = new mongoose.Types.ObjectId();
    usersStore.push({
      _id: citizenId,
      name: 'Citizen One',
      email: 'citizen1@example.com',
      role: 'citizen',
      isActive: true,
    });

    const complaintId = new mongoose.Types.ObjectId();
    const previewUrl = await sendStatusChangeEmail(
      { _id: complaintId, title: 'Broken Streetlight', citizenId },
      'submitted',
      'in_progress',
    );

    expect(previewUrl).toBe('https://ethereal.email/message/mock');
    expect(sendMailMock).toHaveBeenCalledTimes(1);
    const mailArgs = sendMailMock.mock.calls[0]?.[0] as {
      to: string;
      subject: string;
      html: string;
    };
    expect(mailArgs.to).toBe('citizen1@example.com');
    expect(mailArgs.subject).toContain('Broken Streetlight');
    expect(mailArgs.html).toContain('in_progress');
    expect(mailArgs.html).toContain(`/complaints/${complaintId.toString()}`);
  });

  it('creates in-app notifications and notifies active admins on escalation', async () => {
    const { createInAppNotification, notifyAdminsOfEscalation, sendStatusChangeEmail } =
      await import('../services/notification.service.js');

    const adminId = new mongoose.Types.ObjectId();
    usersStore.push({
      _id: adminId,
      name: 'Admin User',
      email: 'admin@example.com',
      role: 'admin',
      isActive: true,
    });

    const complaintId = new mongoose.Types.ObjectId();
    const created = await createInAppNotification(
      adminId,
      'assignment',
      'Test Title',
      'Test Message',
      complaintId,
    );
    expect(created.read).toBe(false);

    await notifyAdminsOfEscalation({ _id: complaintId, title: 'Drainage Flood' }, 'in_progress');

    expect(notificationsStore).toHaveLength(2);
    expect(notificationsStore.some((n) => n.type === 'escalation')).toBe(true);

    // Gracefully handles missing citizen email
    const missingUrl = await sendStatusChangeEmail(
      { _id: complaintId, title: 'No User', citizenId: new mongoose.Types.ObjectId() },
      'submitted',
      'assigned',
    );
    expect(missingUrl).toBeNull();
  });
});
