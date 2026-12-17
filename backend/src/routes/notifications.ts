import { Router } from 'express';
import mongoose from 'mongoose';
import { authenticate } from '../auth/index.js';
import { Notification } from '../models/Notification.js';

export const notificationsRouter = Router();

notificationsRouter.use(authenticate);

// GET /api/notifications - paginated list for current user
notificationsRouter.get('/', async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;
    const unreadOnly = req.query.unreadOnly === 'true';

    const userId = new mongoose.Types.ObjectId(req.user!.id);
    const filter: Record<string, unknown> = { userId };
    if (unreadOnly) {
      filter.read = false;
    }

    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(filter)
        .populate('relatedComplaintId', 'title status priority')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Notification.countDocuments(filter),
      Notification.countDocuments({ userId, read: false }),
    ]);

    res.status(200).json({
      notifications,
      unreadCount,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('List notifications error:', error);
    res.status(500).json({ message: 'Failed to fetch notifications' });
  }
});

// PATCH / PUT /api/notifications/read-all - mark all notifications as read
async function markAllAsRead(
  req: Parameters<Parameters<typeof notificationsRouter.patch>[1]>[0],
  res: Parameters<Parameters<typeof notificationsRouter.patch>[1]>[1],
): Promise<void> {
  try {
    const result = await Notification.updateMany(
      { userId: new mongoose.Types.ObjectId(req.user!.id), read: false },
      { $set: { read: true } },
    );

    res.status(200).json({
      message: 'All notifications marked as read',
      modifiedCount: result.modifiedCount,
    });
  } catch (error) {
    console.error('Mark all notifications read error:', error);
    res.status(500).json({ message: 'Failed to mark notifications as read' });
  }
}

notificationsRouter.patch('/read-all', markAllAsRead);
notificationsRouter.put('/read-all', markAllAsRead);

// PATCH / PUT /api/notifications/:id/read - mark single notification as read
async function markOneAsRead(
  req: Parameters<Parameters<typeof notificationsRouter.patch>[1]>[0],
  res: Parameters<Parameters<typeof notificationsRouter.patch>[1]>[1],
): Promise<void> {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({ message: 'Invalid notification ID' });
      return;
    }

    const notification = await Notification.findOneAndUpdate(
      { _id: id, userId: new mongoose.Types.ObjectId(req.user!.id) },
      { $set: { read: true } },
      { new: true },
    );

    if (!notification) {
      res.status(404).json({ message: 'Notification not found' });
      return;
    }

    res.status(200).json({ notification });
  } catch (error) {
    console.error('Mark notification read error:', error);
    res.status(500).json({ message: 'Failed to mark notification as read' });
  }
}

notificationsRouter.patch('/:id/read', markOneAsRead);
notificationsRouter.put('/:id/read', markOneAsRead);
