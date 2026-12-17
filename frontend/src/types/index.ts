export type UserRole = 'citizen' | 'ward_officer' | 'admin';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  wardId?: string;
  phone?: string;
  avatar?: string;
  isActive: boolean;
  lastLogin?: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationItem {
  _id: string;
  type: 'status_change' | 'assignment' | 'escalation' | 'comment';
  title: string;
  message: string;
  read: boolean;
  relatedComplaintId?: {
    _id: string;
    title: string;
    status: string;
    priority: string;
  };
  createdAt: string;
}

export type ComplaintCategory =
  'pothole' | 'streetlight' | 'drainage' | 'garbage' | 'water' | 'other';

export type ComplaintStatus =
  'submitted' | 'assigned' | 'in_progress' | 'resolved' | 'rejected' | 'escalated';

export type ComplaintPriority = 'low' | 'medium' | 'high' | 'critical';

export interface ComplaintTimelineEntry {
  action: string;
  status?: ComplaintStatus;
  comment?: string;
  actorId?: {
    _id: string;
    name: string;
    role: UserRole;
  };
  createdAt: string;
}

export interface ComplaintItem {
  _id: string;
  title: string;
  description: string;
  category: ComplaintCategory;
  status: ComplaintStatus;
  priority: ComplaintPriority;
  location: {
    type: 'Point';
    coordinates: [number, number];
  };
  address: string;
  wardId?: {
    _id: string;
    number: string;
    name: string;
    boundaries?: {
      type: 'Polygon';
      coordinates: number[][][];
    };
  };
  citizenId?: {
    _id: string;
    name: string;
    email: string;
  };
  assignedOfficerId?: {
    _id: string;
    name: string;
    email: string;
    phone?: string;
  };
  photos: string[];
  slaDeadline?: string;
  resolvedAt?: string;
  timeline: ComplaintTimelineEntry[];
  createdAt: string;
  updatedAt: string;
}
