import cron, { type ScheduledTask } from 'node-cron';
import { Complaint, type ComplaintStatus } from '../models/Complaint.js';
import {
  createInAppNotification,
  notifyAdminsOfEscalation,
  sendStatusChangeEmail,
} from '../services/notification.service.js';

const ACTIVE_SLA_STATUSES: ComplaintStatus[] = ['submitted', 'assigned', 'in_progress'];

export async function runSlaEscalationCheck(): Promise<number> {
  const now = new Date();
  const overdueComplaints = await Complaint.find({
    status: { $in: ACTIVE_SLA_STATUSES },
    slaDeadline: { $lt: now },
  });

  let escalatedCount = 0;

  for (const complaint of overdueComplaints) {
    const previousStatus = complaint.status;
    const originalDeadline = complaint.slaDeadline;
    const escalatedAt = new Date();

    complaint.status = 'escalated';
    complaint.timeline.push({
      action: `Auto-escalated due to SLA breach (from ${previousStatus})`,
      status: 'escalated',
      actorId: complaint.assignedOfficerId ?? complaint.citizenId,
      createdAt: escalatedAt,
    });

    await complaint.save();
    escalatedCount += 1;

    await Promise.all([
      notifyAdminsOfEscalation(complaint, previousStatus),
      createInAppNotification(
        complaint.citizenId,
        'escalation',
        'Complaint escalated due to SLA breach',
        `Your complaint "${complaint.title}" exceeded its SLA deadline and has been escalated.`,
        complaint._id,
      ),
    ]);

    void sendStatusChangeEmail(complaint, previousStatus, 'escalated');

    console.log(
      JSON.stringify({
        event: 'sla_escalation',
        complaintId: complaint._id.toString(),
        originalDeadline: originalDeadline?.toISOString() ?? null,
        escalatedAt: escalatedAt.toISOString(),
      }),
    );
  }

  return escalatedCount;
}

export function startSlaEscalationJob(): ScheduledTask {
  return cron.schedule('*/30 * * * *', () => {
    void runSlaEscalationCheck().catch((error) => {
      console.error('SLA escalation job failed:', error);
    });
  });
}
