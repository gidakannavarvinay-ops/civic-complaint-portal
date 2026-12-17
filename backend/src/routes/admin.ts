import { Router } from 'express';
import mongoose from 'mongoose';
import { authenticate, authorize } from '../auth/index.js';
import { Complaint } from '../models/Complaint.js';
import { User, type UserRole } from '../models/User.js';
import { Ward } from '../models/Ward.js';

export const adminRouter = Router();

adminRouter.use(authenticate, authorize('admin'));

const VALID_ROLES = new Set<UserRole>(['citizen', 'ward_officer', 'admin']);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// GET /api/admin/users - paginated, filter by role, search by name/email
adminRouter.get('/users', async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {};

    const role = req.query.role as string | undefined;
    if (role) {
      if (!VALID_ROLES.has(role as UserRole)) {
        res.status(400).json({ message: 'Invalid role filter' });
        return;
      }
      filter.role = role;
    }

    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    if (search) {
      const pattern = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ name: pattern }, { email: pattern }];
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .select('-passwordHash -refreshTokenHash')
        .populate('wardId', 'number name')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      User.countDocuments(filter),
    ]);

    res.status(200).json({
      users,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Admin list users error:', error);
    res.status(500).json({ message: 'Failed to fetch users' });
  }
});

// PUT /api/admin/users/:id - toggle isActive, change role, reassign ward
adminRouter.put('/users/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({ message: 'Invalid user ID' });
      return;
    }

    const user = await User.findById(id).select('-passwordHash -refreshTokenHash');
    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    const { isActive, role, wardId } = req.body as {
      isActive?: boolean;
      role?: string;
      wardId?: string | null;
    };

    if (isActive !== undefined) {
      if (typeof isActive !== 'boolean') {
        res.status(400).json({ message: 'isActive must be a boolean' });
        return;
      }
      if (!isActive && req.user!.id === id) {
        res.status(400).json({ message: 'You cannot deactivate your own admin account' });
        return;
      }
      user.isActive = isActive;
    }

    if (role !== undefined) {
      if (!VALID_ROLES.has(role as UserRole)) {
        res.status(400).json({ message: 'Invalid role' });
        return;
      }
      if (role !== 'admin' && req.user!.id === id) {
        res.status(400).json({ message: 'You cannot demote your own admin account' });
        return;
      }
      user.role = role as UserRole;
    }

    if (wardId !== undefined) {
      if (wardId === null || wardId === '') {
        user.wardId = undefined;
      } else {
        if (!mongoose.isValidObjectId(wardId)) {
          res.status(400).json({ message: 'Invalid wardId' });
          return;
        }
        const ward = await Ward.findById(wardId).select('_id');
        if (!ward) {
          res.status(404).json({ message: 'Target ward not found' });
          return;
        }
        user.wardId = ward._id;
      }
    }

    await user.save();
    const populated = await user.populate('wardId', 'number name');

    res.status(200).json({ user: populated });
  } catch (error) {
    console.error('Admin update user error:', error);
    res.status(500).json({ message: 'Failed to update user' });
  }
});

// GET /api/admin/analytics - complaint totals, breakdowns, avg resolution time, SLA breach rate
adminRouter.get('/analytics', async (_req, res) => {
  try {
    const now = new Date();

    const [analytics] = await Complaint.aggregate([
      {
        $facet: {
          overview: [
            {
              $group: {
                _id: null,
                totalComplaints: { $sum: 1 },
                escalatedCount: {
                  $sum: { $cond: [{ $eq: ['$status', 'escalated'] }, 1, 0] },
                },
                withSlaCount: {
                  $sum: { $cond: [{ $ne: ['$slaDeadline', null] }, 1, 0] },
                },
                slaBreachCount: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          { $ne: ['$slaDeadline', null] },
                          {
                            $or: [
                              { $eq: ['$status', 'escalated'] },
                              {
                                $and: [
                                  { $ne: ['$resolvedAt', null] },
                                  { $gt: ['$resolvedAt', '$slaDeadline'] },
                                ],
                              },
                              {
                                $and: [
                                  { $eq: ['$resolvedAt', null] },
                                  { $lt: ['$slaDeadline', now] },
                                ],
                              },
                            ],
                          },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
                avgResolutionTimeMs: {
                  $avg: {
                    $cond: [
                      { $and: [{ $eq: ['$status', 'resolved'] }, { $ne: ['$resolvedAt', null] }] },
                      { $subtract: ['$resolvedAt', '$createdAt'] },
                      null,
                    ],
                  },
                },
              },
            },
          ],
          byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
          byCategory: [{ $group: { _id: '$category', count: { $sum: 1 } } }],
          byDate: [
            {
              $group: {
                _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
                count: { $sum: 1 },
              },
            },
            { $sort: { _id: 1 } },
            { $limit: 30 },
          ],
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

    const overview = analytics?.overview?.[0];
    const totalComplaints: number = overview?.totalComplaints ?? 0;
    const withSlaCount: number = overview?.withSlaCount ?? 0;
    const slaBreachCount: number = overview?.slaBreachCount ?? 0;
    const avgResolutionTimeHours =
      typeof overview?.avgResolutionTimeMs === 'number'
        ? Number((overview.avgResolutionTimeMs / (1000 * 60 * 60)).toFixed(2))
        : 0;
    const slaBreachRate =
      withSlaCount > 0 ? Number(((slaBreachCount / withSlaCount) * 100).toFixed(2)) : 0;

    res.status(200).json({
      totalComplaints,
      escalatedCount: overview?.escalatedCount ?? 0,
      avgResolutionTimeHours,
      slaBreachRate,
      byStatus: analytics?.byStatus ?? [],
      byCategory: analytics?.byCategory ?? [],
      byDate: analytics?.byDate ?? [],
      byWard: analytics?.byWard ?? [],
    });
  } catch (error) {
    console.error('Admin analytics error:', error);
    res.status(500).json({ message: 'Failed to compute analytics' });
  }
});

// GET /api/admin/analytics/officer-performance - resolved, avg time, overdue count per officer
adminRouter.get('/analytics/officer-performance', async (_req, res) => {
  try {
    const now = new Date();

    const performance = await Complaint.aggregate([
      { $match: { assignedOfficerId: { $ne: null } } },
      {
        $group: {
          _id: '$assignedOfficerId',
          totalAssigned: { $sum: 1 },
          resolvedCount: {
            $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] },
          },
          overdueCount: {
            $sum: {
              $cond: [
                {
                  $or: [
                    { $eq: ['$status', 'escalated'] },
                    {
                      $and: [
                        { $in: ['$status', ['submitted', 'assigned', 'in_progress']] },
                        { $ne: ['$slaDeadline', null] },
                        { $lt: ['$slaDeadline', now] },
                      ],
                    },
                  ],
                },
                1,
                0,
              ],
            },
          },
          avgResolutionTimeMs: {
            $avg: {
              $cond: [
                { $and: [{ $eq: ['$status', 'resolved'] }, { $ne: ['$resolvedAt', null] }] },
                { $subtract: ['$resolvedAt', '$createdAt'] },
                null,
              ],
            },
          },
        },
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'officer',
        },
      },
      { $unwind: '$officer' },
      {
        $project: {
          _id: 0,
          officerId: '$_id',
          name: '$officer.name',
          email: '$officer.email',
          totalAssigned: 1,
          resolvedCount: 1,
          overdueCount: 1,
          avgResolutionTimeHours: {
            $cond: [
              { $ne: ['$avgResolutionTimeMs', null] },
              { $round: [{ $divide: ['$avgResolutionTimeMs', 1000 * 60 * 60] }, 2] },
              0,
            ],
          },
        },
      },
      { $sort: { resolvedCount: -1, overdueCount: 1 } },
    ]);

    res.status(200).json({ officers: performance });
  } catch (error) {
    console.error('Officer performance error:', error);
    res.status(500).json({ message: 'Failed to compute officer performance' });
  }
});

interface GeoJsonFeature {
  type?: string;
  geometry?: {
    type?: string;
    coordinates?: number[][][];
  };
  properties?: {
    number?: string;
    wardNumber?: string;
    code?: string;
    name?: string;
    wardName?: string;
    officerId?: string;
  };
}

// POST /api/admin/wards/bulk-import - accept GeoJSON FeatureCollection, create wards in batch
adminRouter.post('/wards/bulk-import', async (req, res) => {
  try {
    const { type, features } = req.body as {
      type?: string;
      features?: GeoJsonFeature[];
    };

    if (type !== 'FeatureCollection' || !Array.isArray(features) || features.length === 0) {
      res.status(400).json({
        message: 'Request body must be a GeoJSON FeatureCollection with a non-empty features array',
      });
      return;
    }

    const existingWards = await Ward.find().select('number');
    const existingNumbers = new Set(existingWards.map((w) => w.number));
    const seenNumbers = new Set<string>();
    const officerIds = features
      .map((feature) => feature.properties?.officerId)
      .filter((id): id is string => typeof id === 'string' && mongoose.isValidObjectId(id));
    const validOfficerIds = new Set(
      (await User.find({ _id: { $in: officerIds }, role: 'ward_officer' }).select('_id')).map(
        (user) => user._id.toString(),
      ),
    );

    const toInsert: Array<{
      number: string;
      name: string;
      boundaries: { type: 'Polygon'; coordinates: number[][][] };
      officerId?: mongoose.Types.ObjectId;
    }> = [];
    const errors: Array<{ index: number; reason: string }> = [];

    features.forEach((feature, index) => {
      const props = feature.properties ?? {};
      const wardNumber = (props.number ?? props.wardNumber ?? props.code ?? '').toString().trim();
      const wardName = (props.name ?? props.wardName ?? '').toString().trim();

      if (!wardNumber || !wardName) {
        errors.push({ index, reason: 'Missing ward number or name in feature properties' });
        return;
      }

      if (
        feature.geometry?.type !== 'Polygon' ||
        !Array.isArray(feature.geometry.coordinates) ||
        feature.geometry.coordinates.length === 0
      ) {
        errors.push({ index, reason: `Ward ${wardNumber}: geometry must be a GeoJSON Polygon` });
        return;
      }

      if (existingNumbers.has(wardNumber) || seenNumbers.has(wardNumber)) {
        errors.push({ index, reason: `Ward ${wardNumber}: duplicate ward number` });
        return;
      }

      let officerObjectId: mongoose.Types.ObjectId | undefined;
      if (props.officerId) {
        if (
          !mongoose.isValidObjectId(props.officerId) ||
          !validOfficerIds.has(props.officerId.toString())
        ) {
          errors.push({
            index,
            reason: `Ward ${wardNumber}: officerId must belong to a ward officer`,
          });
          return;
        }
        officerObjectId = new mongoose.Types.ObjectId(props.officerId);
      }

      seenNumbers.add(wardNumber);
      toInsert.push({
        number: wardNumber,
        name: wardName,
        boundaries: {
          type: 'Polygon',
          coordinates: feature.geometry.coordinates,
        },
        officerId: officerObjectId,
      });
    });

    const createdWards = toInsert.length > 0 ? await Ward.insertMany(toInsert) : [];

    res.status(201).json({
      createdCount: createdWards.length,
      skippedCount: errors.length,
      wards: createdWards,
      errors,
    });
  } catch (error) {
    console.error('Bulk import wards error:', error);
    res.status(500).json({ message: 'Failed to bulk import wards' });
  }
});
