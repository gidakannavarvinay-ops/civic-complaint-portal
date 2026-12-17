import { Router } from 'express';
import mongoose from 'mongoose';
import { authenticate, authorize } from '../auth/index.js';
import {
  cleanupUploadedPhotos,
  persistUploadedPhotos,
  type UploadedPhoto,
  uploadComplaintPhotos,
} from '../middleware/upload.js';
import {
  Complaint,
  type ComplaintCategory,
  type ComplaintPriority,
  type ComplaintStatus,
} from '../models/Complaint.js';
import { User } from '../models/User.js';
import { Ward } from '../models/Ward.js';
import {
  createInAppNotification,
  notifyAdminsOfEscalation,
  sendStatusChangeEmail,
} from '../services/notification.service.js';
import {
  calculateSlaDeadline,
  findWardByPoint,
  getAllowedTransitions,
  isValidStatusTransition,
} from '../utils/complaintHelpers.js';

export const complaintsRouter = Router();

complaintsRouter.use(authenticate);

const VALID_CATEGORIES = new Set<ComplaintCategory>([
  'pothole',
  'streetlight',
  'drainage',
  'garbage',
  'water',
  'other',
]);

const VALID_PRIORITIES = new Set<ComplaintPriority>(['low', 'medium', 'high', 'critical']);

const VALID_STATUSES = new Set<ComplaintStatus>([
  'submitted',
  'assigned',
  'in_progress',
  'resolved',
  'rejected',
  'escalated',
]);

async function getOfficerWardIds(officerId: string): Promise<mongoose.Types.ObjectId[]> {
  const [assignedWards, officer] = await Promise.all([
    Ward.find({ officerId }).select('_id'),
    User.findById(officerId).select('wardId'),
  ]);

  const wardIdSet = new Set<string>(assignedWards.map((w) => w._id.toString()));
  if (officer?.wardId) {
    wardIdSet.add(officer.wardId.toString());
  }

  return Array.from(wardIdSet).map((id) => new mongoose.Types.ObjectId(id));
}

function parseCoordinates(body: Record<string, unknown>): [number, number] | null {
  let rawLocation = body.location;
  if (typeof rawLocation === 'string') {
    try {
      rawLocation = JSON.parse(rawLocation);
    } catch {
      return null;
    }
  }

  if (rawLocation && typeof rawLocation === 'object') {
    const coords = Array.isArray(rawLocation)
      ? rawLocation
      : (rawLocation as { coordinates?: unknown }).coordinates;
    if (
      Array.isArray(coords) &&
      coords.length === 2 &&
      Number.isFinite(Number(coords[0])) &&
      Number.isFinite(Number(coords[1])) &&
      Number(coords[0]) >= -180 &&
      Number(coords[0]) <= 180 &&
      Number(coords[1]) >= -90 &&
      Number(coords[1]) <= 90
    ) {
      return [Number(coords[0]), Number(coords[1])];
    }
  }

  if (body.longitude !== undefined && body.latitude !== undefined) {
    const lng = Number(body.longitude);
    const lat = Number(body.latitude);
    if (
      Number.isFinite(lng) &&
      Number.isFinite(lat) &&
      lng >= -180 &&
      lng <= 180 &&
      lat >= -90 &&
      lat <= 90
    ) {
      return [lng, lat];
    }
  }

  return null;
}

// GET /api/complaints - paginated, filterable, role-scoped
complaintsRouter.get('/', async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 10));
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {};

    const status = req.query.status as string | undefined;
    if (status && VALID_STATUSES.has(status as ComplaintStatus)) {
      filter.status = status;
    }

    const category = req.query.category as string | undefined;
    if (category && VALID_CATEGORIES.has(category as ComplaintCategory)) {
      filter.category = category;
    }

    const priority = req.query.priority as string | undefined;
    if (priority && VALID_PRIORITIES.has(priority as ComplaintPriority)) {
      filter.priority = priority;
    }

    const wardParam = (req.query.ward ?? req.query.wardId) as string | undefined;
    if (wardParam) {
      if (!mongoose.isValidObjectId(wardParam)) {
        res.status(400).json({ message: 'Invalid ward ID filter' });
        return;
      }
      filter.wardId = new mongoose.Types.ObjectId(wardParam);
    }

    const user = req.user!;
    if (user.role === 'citizen') {
      filter.citizenId = new mongoose.Types.ObjectId(user.id);
    } else if (user.role === 'ward_officer') {
      const officerWardIds = await getOfficerWardIds(user.id);
      if (officerWardIds.length === 0) {
        res.status(200).json({
          complaints: [],
          pagination: { page, limit, total: 0, totalPages: 0 },
        });
        return;
      }

      if (filter.wardId) {
        const requestedWard = (filter.wardId as mongoose.Types.ObjectId).toString();
        const allowed = officerWardIds.some((id) => id.toString() === requestedWard);
        if (!allowed) {
          res.status(200).json({
            complaints: [],
            pagination: { page, limit, total: 0, totalPages: 0 },
          });
          return;
        }
      } else {
        filter.wardId = { $in: officerWardIds };
      }
    }

    const [complaints, total] = await Promise.all([
      Complaint.find(filter)
        .populate('wardId', 'number name boundaries')
        .populate('citizenId', 'name email')
        .populate('assignedOfficerId', 'name email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Complaint.countDocuments(filter),
    ]);

    res.status(200).json({
      complaints,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('List complaints error:', error);
    res.status(500).json({ message: 'Failed to fetch complaints' });
  }
});

// GET /api/complaints/stats/summary - counts by status/category/ward (admin/officer)
complaintsRouter.get('/stats/summary', authorize('admin', 'ward_officer'), async (req, res) => {
  try {
    const matchStage: Record<string, unknown> = {};
    const user = req.user!;

    if (user.role === 'ward_officer') {
      const officerWardIds = await getOfficerWardIds(user.id);
      matchStage.wardId = { $in: officerWardIds };
    }

    const [result] = await Complaint.aggregate([
      { $match: matchStage },
      {
        $facet: {
          total: [{ $count: 'count' }],
          byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
          byCategory: [{ $group: { _id: '$category', count: { $sum: 1 } } }],
          byWard: [
            { $group: { _id: '$wardId', count: { $sum: 1 } } },
            {
              $lookup: {
                from: 'wards',
                localField: '_id',
                foreignField: '_id',
                as: 'ward',
              },
            },
            { $unwind: { path: '$ward', preserveNullAndEmptyArrays: true } },
            {
              $project: {
                wardId: '$_id',
                wardNumber: '$ward.number',
                wardName: '$ward.name',
                count: 1,
                _id: 0,
              },
            },
          ],
        },
      },
    ]);

    const byStatus = (result?.byStatus ?? []) as Array<{ _id: ComplaintStatus; count: number }>;
    const escalatedEntry = byStatus.find((entry) => entry._id === 'escalated');

    res.status(200).json({
      total: result?.total?.[0]?.count ?? 0,
      escalatedCount: escalatedEntry?.count ?? 0,
      byStatus,
      byCategory: result?.byCategory ?? [],
      byWard: result?.byWard ?? [],
    });
  } catch (error) {
    console.error('Complaint stats error:', error);
    res.status(500).json({ message: 'Failed to compute complaint statistics' });
  }
});

// POST /api/complaints - citizen creates complaint with photos, auto-assigned ward & SLA
complaintsRouter.post('/', authorize('citizen'), uploadComplaintPhotos, async (req, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const category = typeof body.category === 'string' ? body.category : '';
    const address = typeof body.address === 'string' ? body.address.trim() : '';
    const priority = (typeof body.priority === 'string' ? body.priority : 'medium') as string;

    if (
      !title ||
      !description ||
      !address ||
      !VALID_CATEGORIES.has(category as ComplaintCategory)
    ) {
      res.status(400).json({
        message: 'Valid title, description, category, and address are required',
      });
      return;
    }

    if (!VALID_PRIORITIES.has(priority as ComplaintPriority)) {
      res.status(400).json({ message: 'Invalid priority value' });
      return;
    }

    const coordinates = parseCoordinates(body);
    if (!coordinates) {
      res.status(400).json({
        message: 'Valid GeoJSON location coordinates [longitude, latitude] are required',
      });
      return;
    }

    const matchedWard = await findWardByPoint(coordinates);
    if (!matchedWard) {
      res.status(400).json({
        message: 'No ward found covering the specified location coordinates',
      });
      return;
    }

    const files = req.files as Express.Multer.File[] | undefined;
    let uploadedPhotos: UploadedPhoto[] = [];

    try {
      uploadedPhotos = await persistUploadedPhotos(files);
      const photos = uploadedPhotos.map((p) => p.url);

      const initialStatus: ComplaintStatus = matchedWard.officerId ? 'assigned' : 'submitted';
      const slaDeadline = calculateSlaDeadline(priority as ComplaintPriority);
      const citizenObjectId = new mongoose.Types.ObjectId(req.user!.id);

      const complaint = await Complaint.create({
        title,
        description,
        category: category as ComplaintCategory,
        priority: priority as ComplaintPriority,
        status: initialStatus,
        location: {
          type: 'Point',
          coordinates,
        },
        address,
        wardId: matchedWard._id,
        citizenId: citizenObjectId,
        assignedOfficerId: matchedWard.officerId,
        photos,
        slaDeadline,
        timeline: [
          {
            action: 'Complaint submitted',
            status: initialStatus,
            actorId: citizenObjectId,
            createdAt: new Date(),
          },
        ],
      });

      const populated = await complaint.populate([
        { path: 'wardId', select: 'number name' },
        { path: 'assignedOfficerId', select: 'name email' },
      ]);

      if (complaint.assignedOfficerId) {
        try {
          await createInAppNotification(
            complaint.assignedOfficerId,
            'assignment',
            'New complaint in your ward',
            `A new ${complaint.priority} priority complaint "${complaint.title}" was submitted.`,
            complaint._id,
          );
        } catch (notificationError) {
          console.error('Complaint created but assignment notification failed:', notificationError);
        }
      }

      res.status(201).json({ complaint: populated });
    } catch (creationError) {
      await cleanupUploadedPhotos(uploadedPhotos);
      throw creationError;
    }
  } catch (error) {
    console.error('Create complaint error:', error);
    res.status(500).json({ message: 'Failed to create complaint' });
  }
});

// GET /api/complaints/:id - details with timeline
complaintsRouter.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({ message: 'Invalid complaint ID' });
      return;
    }

    const complaint = await Complaint.findById(id)
      .populate('wardId', 'number name')
      .populate('citizenId', 'name email')
      .populate('assignedOfficerId', 'name email phone')
      .populate('timeline.actorId', 'name role');

    if (!complaint) {
      res.status(404).json({ message: 'Complaint not found' });
      return;
    }

    const user = req.user!;
    if (user.role === 'citizen') {
      const citizenId =
        (complaint.citizenId as { _id?: mongoose.Types.ObjectId })._id?.toString() ??
        complaint.citizenId.toString();
      if (citizenId !== user.id) {
        res.status(403).json({ message: 'Access denied' });
        return;
      }
    } else if (user.role === 'ward_officer') {
      const officerWardIds = await getOfficerWardIds(user.id);
      const complaintWardId =
        (complaint.wardId as { _id?: mongoose.Types.ObjectId })._id?.toString() ??
        complaint.wardId.toString();
      if (!officerWardIds.some((wId) => wId.toString() === complaintWardId)) {
        res.status(403).json({ message: 'Access denied' });
        return;
      }
    }

    res.status(200).json({ complaint });
  } catch (error) {
    console.error('Get complaint error:', error);
    res.status(500).json({ message: 'Failed to fetch complaint details' });
  }
});

// PUT /api/complaints/:id/status - transition status, validate transitions, set resolvedAt
complaintsRouter.put('/:id/status', authorize('ward_officer', 'admin'), async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({ message: 'Invalid complaint ID' });
      return;
    }

    const { status, comment } = req.body as {
      status?: string;
      comment?: string;
    };

    if (!status || !VALID_STATUSES.has(status as ComplaintStatus)) {
      res.status(400).json({ message: 'Valid status is required' });
      return;
    }

    const complaint = await Complaint.findById(id);
    if (!complaint) {
      res.status(404).json({ message: 'Complaint not found' });
      return;
    }

    const user = req.user!;
    if (user.role === 'ward_officer') {
      const officerWardIds = await getOfficerWardIds(user.id);
      if (!officerWardIds.some((wId) => wId.toString() === complaint.wardId.toString())) {
        res.status(403).json({ message: 'You can only update complaints in your assigned ward' });
        return;
      }
    }

    const nextStatus = status as ComplaintStatus;
    if (!isValidStatusTransition(complaint.status, nextStatus)) {
      res.status(400).json({
        message: `Invalid status transition from '${complaint.status}' to '${nextStatus}'`,
        allowedTransitions: getAllowedTransitions(complaint.status),
      });
      return;
    }

    const previousStatus = complaint.status;
    complaint.status = nextStatus;
    if (nextStatus === 'resolved') {
      complaint.resolvedAt = new Date();
    }

    complaint.timeline.push({
      action: `Status changed from ${previousStatus} to ${nextStatus}`,
      status: nextStatus,
      comment: typeof comment === 'string' ? comment.trim() || undefined : undefined,
      actorId: new mongoose.Types.ObjectId(user.id),
      createdAt: new Date(),
    });

    await complaint.save();

    await createInAppNotification(
      complaint.citizenId,
      nextStatus === 'escalated' ? 'escalation' : 'status_change',
      `Complaint status updated to ${nextStatus}`,
      `Your complaint "${complaint.title}" moved from ${previousStatus} to ${nextStatus}.`,
      complaint._id,
    );

    if (nextStatus === 'escalated') {
      await notifyAdminsOfEscalation(complaint, previousStatus);
    }

    void sendStatusChangeEmail(complaint, previousStatus, nextStatus);

    res.status(200).json({ complaint });
  } catch (error) {
    console.error('Update complaint status error:', error);
    res.status(500).json({ message: 'Failed to update complaint status' });
  }
});

// POST /api/complaints/:id/assign - admin reassigns officer
complaintsRouter.post('/:id/assign', authorize('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const { officerId, comment } = req.body as {
      officerId?: string;
      comment?: string;
    };

    if (!mongoose.isValidObjectId(id) || !officerId || !mongoose.isValidObjectId(officerId)) {
      res.status(400).json({ message: 'Valid complaint ID and officerId are required' });
      return;
    }

    const [complaint, officer] = await Promise.all([
      Complaint.findById(id),
      User.findById(officerId),
    ]);

    if (!complaint) {
      res.status(404).json({ message: 'Complaint not found' });
      return;
    }

    if (!officer || officer.role !== 'ward_officer') {
      res.status(404).json({ message: 'Target officer not found or invalid role' });
      return;
    }

    complaint.assignedOfficerId = officer._id;
    if (complaint.status === 'submitted') {
      complaint.status = 'assigned';
    }

    complaint.timeline.push({
      action: `Assigned to ${officer.name}`,
      status: complaint.status,
      comment: typeof comment === 'string' ? comment.trim() || undefined : undefined,
      actorId: new mongoose.Types.ObjectId(req.user!.id),
      createdAt: new Date(),
    });

    await complaint.save();

    await createInAppNotification(
      officer._id,
      'assignment',
      'New complaint assigned',
      `Complaint "${complaint.title}" has been assigned to you.`,
      complaint._id,
    );

    const populated = await complaint.populate('assignedOfficerId', 'name email');
    res.status(200).json({ complaint: populated });
  } catch (error) {
    console.error('Assign complaint error:', error);
    res.status(500).json({ message: 'Failed to assign complaint' });
  }
});

// POST /api/complaints/:id/assign-self - ward_officer assigns complaint in their ward to self
complaintsRouter.post('/:id/assign-self', authorize('ward_officer'), async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({ message: 'Invalid complaint ID' });
      return;
    }

    const complaint = await Complaint.findById(id);
    if (!complaint) {
      res.status(404).json({ message: 'Complaint not found' });
      return;
    }

    const user = req.user!;
    const officerWardIds = await getOfficerWardIds(user.id);
    if (!officerWardIds.some((wId) => wId.toString() === complaint.wardId.toString())) {
      res.status(403).json({ message: 'You can only assign complaints in your assigned ward' });
      return;
    }

    const officer = await User.findById(user.id).select('name email');
    complaint.assignedOfficerId = new mongoose.Types.ObjectId(user.id);
    if (complaint.status === 'submitted') {
      complaint.status = 'assigned';
    }

    complaint.timeline.push({
      action: `Self-assigned by ${officer?.name ?? 'Ward Officer'}`,
      status: complaint.status,
      actorId: new mongoose.Types.ObjectId(user.id),
      createdAt: new Date(),
    });

    await complaint.save();
    const populated = await complaint.populate('assignedOfficerId', 'name email');
    res.status(200).json({ complaint: populated });
  } catch (error) {
    console.error('Self-assign complaint error:', error);
    res.status(500).json({ message: 'Failed to self-assign complaint' });
  }
});
