import mongoose, { Schema, model } from 'mongoose';

export type ComplaintCategory =
  'pothole' | 'streetlight' | 'drainage' | 'garbage' | 'water' | 'other';

export type ComplaintStatus =
  'submitted' | 'assigned' | 'in_progress' | 'resolved' | 'rejected' | 'escalated';

export type ComplaintPriority = 'low' | 'medium' | 'high' | 'critical';

export interface IComplaintTimelineEntry {
  action: string;
  status?: ComplaintStatus;
  comment?: string;
  actorId: mongoose.Types.ObjectId;
  createdAt: Date;
}

export interface IComplaint {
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
  wardId: mongoose.Types.ObjectId;
  citizenId: mongoose.Types.ObjectId;
  assignedOfficerId?: mongoose.Types.ObjectId;
  photos: string[];
  slaDeadline?: Date;
  resolvedAt?: Date;
  timeline: IComplaintTimelineEntry[];
  createdAt: Date;
  updatedAt: Date;
}

export interface ComplaintMethods {
  markAsResolved(): Promise<IComplaint>;
}

const TimelineEntrySchema = new Schema<IComplaintTimelineEntry>(
  {
    action: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['submitted', 'assigned', 'in_progress', 'resolved', 'rejected', 'escalated'],
    },
    comment: { type: String, trim: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const ComplaintSchema = new Schema<
  IComplaint,
  mongoose.Model<IComplaint, mongoose.Document>,
  ComplaintMethods
>(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['pothole', 'streetlight', 'drainage', 'garbage', 'water', 'other'],
      required: true,
    },
    status: {
      type: String,
      enum: ['submitted', 'assigned', 'in_progress', 'resolved', 'rejected', 'escalated'],
      default: 'submitted',
    },
    priority: { type: String, enum: ['low', 'medium', 'high', 'critical'], default: 'medium' },
    location: {
      type: { type: String, enum: ['Point'], required: true },
      coordinates: { type: [Number], required: true },
    },
    address: { type: String, required: true, trim: true },
    wardId: { type: Schema.Types.ObjectId, ref: 'Ward', required: true },
    citizenId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    assignedOfficerId: { type: Schema.Types.ObjectId, ref: 'User' },
    photos: { type: [String], default: [] },
    slaDeadline: { type: Date },
    resolvedAt: { type: Date },
    timeline: { type: [TimelineEntrySchema], default: [] },
  },
  {
    timestamps: true,
  },
);

// Indexes
ComplaintSchema.index({ wardId: 1, status: 1 });
ComplaintSchema.index({ citizenId: 1 });
ComplaintSchema.index({ assignedOfficerId: 1 });
ComplaintSchema.index({ location: '2dsphere' });

export const Complaint = model<IComplaint>('Complaint', ComplaintSchema);
