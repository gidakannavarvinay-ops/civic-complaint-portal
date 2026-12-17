import type { ComplaintPriority, ComplaintStatus } from '../models/Complaint.js';
import { Ward } from '../models/Ward.js';

const SLA_HOURS_BY_PRIORITY: Record<ComplaintPriority, number> = {
  critical: 4,
  high: 24,
  medium: 72,
  low: 168,
};

const ALLOWED_STATUS_TRANSITIONS: Record<ComplaintStatus, readonly ComplaintStatus[]> = {
  submitted: ['assigned', 'in_progress', 'rejected', 'escalated'],
  assigned: ['in_progress', 'resolved', 'rejected', 'escalated'],
  in_progress: ['resolved', 'rejected', 'escalated'],
  escalated: ['assigned', 'in_progress', 'resolved', 'rejected'],
  resolved: [],
  rejected: [],
};

export function calculateSlaDeadline(
  priority: ComplaintPriority,
  fromDate: Date = new Date(),
): Date {
  const hours = SLA_HOURS_BY_PRIORITY[priority];
  return new Date(fromDate.getTime() + hours * 60 * 60 * 1000);
}

export function isValidStatusTransition(from: ComplaintStatus, to: ComplaintStatus): boolean {
  return ALLOWED_STATUS_TRANSITIONS[from].includes(to);
}

export function getAllowedTransitions(from: ComplaintStatus): readonly ComplaintStatus[] {
  return ALLOWED_STATUS_TRANSITIONS[from];
}

export async function findWardByPoint(coordinates: [number, number]) {
  return Ward.findOne({
    boundaries: {
      $geoIntersects: {
        $geometry: {
          type: 'Point',
          coordinates,
        },
      },
    },
  });
}
