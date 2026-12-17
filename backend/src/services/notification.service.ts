import type { HydratedDocument, Types } from 'mongoose';
import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env.js';
import type { ComplaintStatus, IComplaint } from '../models/Complaint.js';
import { Notification, type INotification } from '../models/Notification.js';
import { User } from '../models/User.js';

export type NotificationType = INotification['type'];

let cachedTransporter: Transporter | null = null;
let isEtherealTransporter = false;

async function getEmailTransporter(): Promise<Transporter> {
  if (cachedTransporter) {
    return cachedTransporter;
  }

  if (env.nodeEnv === 'production' && env.sendgridApiKey) {
    cachedTransporter = nodemailer.createTransport({
      host: 'smtp.sendgrid.net',
      port: 587,
      secure: false,
      auth: {
        user: 'apikey',
        pass: env.sendgridApiKey,
      },
    });
    isEtherealTransporter = false;
    return cachedTransporter;
  }

  const testAccount = await nodemailer.createTestAccount();
  cachedTransporter = nodemailer.createTransport({
    host: testAccount.smtp.host,
    port: testAccount.smtp.port,
    secure: testAccount.smtp.secure,
    auth: {
      user: testAccount.user,
      pass: testAccount.pass,
    },
  });
  isEtherealTransporter = true;
  return cachedTransporter;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildStatusChangeEmailTemplate(params: {
  recipientName: string;
  complaintTitle: string;
  oldStatus: ComplaintStatus;
  newStatus: ComplaintStatus;
  dashboardUrl: string;
}): { subject: string; text: string; html: string } {
  const { recipientName, complaintTitle, oldStatus, newStatus, dashboardUrl } = params;
  const subject = `Complaint Update: "${complaintTitle}" is now ${newStatus}`;

  const text = [
    `Hello ${recipientName},`,
    '',
    `The status of your complaint "${complaintTitle}" has changed from ${oldStatus} to ${newStatus}.`,
    '',
    `View your complaint on the dashboard: ${dashboardUrl}`,
  ].join('\n');

  const html = `
    <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; color: #1f2937;">
      <h2 style="margin-top: 0; color: #111827;">Complaint Status Updated</h2>
      <p>Hello ${escapeHtml(recipientName)},</p>
      <p>
        Your complaint <strong>${escapeHtml(complaintTitle)}</strong> has been updated:
      </p>
      <p style="padding: 12px 16px; background: #f3f4f6; border-radius: 6px;">
        <strong>Status:</strong> ${escapeHtml(oldStatus)} &rarr; <strong>${escapeHtml(newStatus)}</strong>
      </p>
      <p style="margin-top: 24px;">
        <a href="${escapeHtml(dashboardUrl)}" style="display: inline-block; padding: 10px 18px; background: #2563eb; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: 600;">
          Open Dashboard
        </a>
      </p>
      <p style="margin-top: 16px; font-size: 13px; color: #6b7280;">
        Or copy this link: ${escapeHtml(dashboardUrl)}
      </p>
    </div>
  `.trim();

  return { subject, text, html };
}

export async function sendStatusChangeEmail(
  complaint: Pick<HydratedDocument<IComplaint>, '_id' | 'title' | 'citizenId'>,
  oldStatus: ComplaintStatus,
  newStatus: ComplaintStatus,
): Promise<string | null> {
  try {
    const citizen = await User.findById(complaint.citizenId).select('name email');
    if (!citizen?.email) {
      return null;
    }

    const dashboardUrl = `${env.frontendUrl.replace(/\/$/, '')}/complaints/${complaint._id.toString()}`;
    const template = buildStatusChangeEmailTemplate({
      recipientName: citizen.name,
      complaintTitle: complaint.title,
      oldStatus,
      newStatus,
      dashboardUrl,
    });

    const transporter = await getEmailTransporter();
    const info = await transporter.sendMail({
      from: env.emailFrom,
      to: citizen.email,
      subject: template.subject,
      text: template.text,
      html: template.html,
    });

    if (isEtherealTransporter) {
      const previewUrl = nodemailer.getTestMessageUrl(info);
      if (previewUrl) {
        console.log(`Ethereal email preview URL: ${previewUrl}`);
        return previewUrl;
      }
    }

    return info.messageId;
  } catch (error) {
    console.error('Failed to send status change email:', error);
    return null;
  }
}

export async function createInAppNotification(
  userId: string | Types.ObjectId,
  type: NotificationType,
  title: string,
  message: string,
  complaintId?: string | Types.ObjectId,
) {
  return Notification.create({
    userId,
    type,
    title,
    message,
    relatedComplaintId: complaintId,
  });
}

export async function notifyAdminsOfEscalation(
  complaint: Pick<HydratedDocument<IComplaint>, '_id' | 'title'>,
  previousStatus: ComplaintStatus,
): Promise<void> {
  const admins = await User.find({ role: 'admin', isActive: true }).select('_id');
  if (admins.length === 0) {
    return;
  }

  await Promise.all(
    admins.map((admin) =>
      createInAppNotification(
        admin._id,
        'escalation',
        'Complaint escalated',
        `Complaint "${complaint.title}" was escalated from ${previousStatus}.`,
        complaint._id,
      ),
    ),
  );
}
