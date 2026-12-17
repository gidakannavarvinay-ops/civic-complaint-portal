import mongoose from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const createInAppNotificationMock = vi.fn().mockResolvedValue({});
const notifyAdminsOfEscalationMock = vi.fn().mockResolvedValue(undefined);
const sendStatusChangeEmailMock = vi.fn().mockResolvedValue(null);

interface MockComplaint {
  _id: mongoose.Types.ObjectId;
  title: string;
  status: string;
  citizenId: mongoose.Types.ObjectId;
  assignedOfficerId?: mongoose.Types.ObjectId;
  slaDeadline?: Date;
  timeline: Array<Record<string, unknown>>;
  save: () => Promise<MockComplaint>;
}

const complaintsStore: MockComplaint[] = [];

vi.mock('../models/Complaint.js', () => ({
  Complaint: {
    find: vi.fn(async (query: { status?: { $in?: string[] }; slaDeadline?: { $lt?: Date } }) => {
      const statuses = query.status?.$in ?? [];
      const cutoff = query.slaDeadline?.$lt ?? new Date();
      return complaintsStore.filter(
        (c) =>
          statuses.includes(c.status) &&
          c.slaDeadline !== undefined &&
          c.slaDeadline.getTime() < cutoff.getTime(),
      );
    }),
  },
}));

vi.mock('../services/notification.service.js', () => ({
  createInAppNotification: createInAppNotificationMock,
  notifyAdminsOfEscalation: notifyAdminsOfEscalationMock,
  sendStatusChangeEmail: sendStatusChangeEmailMock,
}));

describe('SLA escalation job', () => {
  beforeEach(() => {
    complaintsStore.length = 0;
    createInAppNotificationMock.mockClear();
    notifyAdminsOfEscalationMock.mockClear();
    sendStatusChangeEmailMock.mockClear();
  });

  it('escalates overdue active complaints and notifies admin + citizen', async () => {
    const { runSlaEscalationCheck } = await import('../jobs/sla-escalation.js');

    const citizenId = new mongoose.Types.ObjectId();
    const overdue: MockComplaint = {
      _id: new mongoose.Types.ObjectId(),
      title: 'Overdue Pothole',
      status: 'assigned',
      citizenId,
      slaDeadline: new Date(Date.now() - 60 * 60 * 1000),
      timeline: [],
      async save() {
        return this;
      },
    };
    const onTime: MockComplaint = {
      _id: new mongoose.Types.ObjectId(),
      title: 'On-time Streetlight',
      status: 'submitted',
      citizenId,
      slaDeadline: new Date(Date.now() + 60 * 60 * 1000),
      timeline: [],
      async save() {
        return this;
      },
    };
    complaintsStore.push(overdue, onTime);

    const count = await runSlaEscalationCheck();
    expect(count).toBe(1);
    expect(overdue.status).toBe('escalated');
    expect(overdue.timeline).toHaveLength(1);
    expect(onTime.status).toBe('submitted');

    expect(notifyAdminsOfEscalationMock).toHaveBeenCalledTimes(1);
    expect(createInAppNotificationMock).toHaveBeenCalledWith(
      citizenId,
      'escalation',
      expect.any(String),
      expect.stringContaining('Overdue Pothole'),
      overdue._id,
    );
    expect(sendStatusChangeEmailMock).toHaveBeenCalledWith(overdue, 'assigned', 'escalated');
  });
});
