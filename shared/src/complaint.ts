export enum ComplaintStatus {
  OPEN = 'OPEN',
  IN_PROGRESS = 'IN_PROGRESS',
  RESOLVED = 'RESOLVED',
  REJECTED = 'REJECTED',
}

export enum ComplaintPriority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  URGENT = 'URGENT',
}

export interface Complaint {
  id: string;
  title: string;
  description: string;
  category: string;
  status: ComplaintStatus;
  priority: ComplaintPriority;
  wardId: string;
  reporterId: string;
  assignedToId?: string;
  location?: string;
  createdAt: string;
  updatedAt: string;
}

export type CreateComplaintInput = Pick<
  Complaint,
  'title' | 'description' | 'category' | 'wardId' | 'location'
> & {
  priority?: ComplaintPriority;
};
