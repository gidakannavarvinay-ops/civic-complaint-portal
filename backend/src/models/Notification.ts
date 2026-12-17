import mongoose, { Schema, model } from 'mongoose';

export interface INotification {
  userId: mongoose.Types.ObjectId;
  type: 'status_change' | 'assignment' | 'escalation' | 'comment';
  title: string;
  message: string;
  read: boolean;
  relatedComplaintId?: mongoose.Types.ObjectId;
  createdAt: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: {
      type: String,
      enum: ['status_change', 'assignment', 'escalation', 'comment'],
      required: true,
    },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    read: { type: Boolean, default: false },
    relatedComplaintId: { type: Schema.Types.ObjectId, ref: 'Complaint' },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  },
);

// Indexes
NotificationSchema.index({ userId: 1, read: 1 });

export const Notification = model<INotification>('Notification', NotificationSchema);
