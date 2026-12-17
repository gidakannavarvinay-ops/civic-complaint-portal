import { Router } from 'express';
import mongoose from 'mongoose';
import { authenticate, authorize } from '../auth/index.js';
import { Complaint } from '../models/Complaint.js';
import { User } from '../models/User.js';
import { Ward } from '../models/Ward.js';

export const wardsRouter = Router();

wardsRouter.use(authenticate, authorize('admin'));

function isValidGeoJsonPolygon(boundaries: unknown): boundaries is {
  type: 'Polygon';
  coordinates: number[][][];
} {
  if (!boundaries || typeof boundaries !== 'object') {
    return false;
  }
  const candidate = boundaries as { type?: unknown; coordinates?: unknown };
  return (
    candidate.type === 'Polygon' &&
    Array.isArray(candidate.coordinates) &&
    candidate.coordinates.length > 0
  );
}

// GET /api/wards - list all with officer name
wardsRouter.get('/', async (_req, res) => {
  try {
    const wards = await Ward.find().populate('officerId', 'name email role').sort({ number: 1 });
    res.status(200).json({ wards });
  } catch (error) {
    console.error('List wards error:', error);
    res.status(500).json({ message: 'Failed to fetch wards' });
  }
});

// POST /api/wards - create ward with GeoJSON boundaries
wardsRouter.post('/', async (req, res) => {
  try {
    const { number, name, boundaries, officerId } = req.body as {
      number?: string;
      name?: string;
      boundaries?: unknown;
      officerId?: string;
    };

    if (!number?.trim() || !name?.trim()) {
      res.status(400).json({ message: 'Ward number and name are required' });
      return;
    }

    if (boundaries !== undefined && !isValidGeoJsonPolygon(boundaries)) {
      res.status(400).json({ message: 'boundaries must be a valid GeoJSON Polygon' });
      return;
    }

    if (officerId !== undefined && officerId !== null) {
      if (!mongoose.isValidObjectId(officerId)) {
        res.status(400).json({ message: 'Invalid officerId' });
        return;
      }
      const officer = await User.findOne({ _id: officerId, role: 'ward_officer' });
      if (!officer) {
        res.status(404).json({ message: 'Assigned ward officer not found' });
        return;
      }
    }

    const existing = await Ward.findOne({ number: number.trim() });
    if (existing) {
      res.status(409).json({ message: 'A ward with this number already exists' });
      return;
    }

    const ward = await Ward.create({
      number: number.trim(),
      name: name.trim(),
      boundaries,
      officerId: officerId || undefined,
    });

    const populated = await ward.populate('officerId', 'name email role');
    res.status(201).json({ ward: populated });
  } catch (error) {
    console.error('Create ward error:', error);
    res.status(500).json({ message: 'Failed to create ward' });
  }
});

// PUT /api/wards/:id - update boundaries, reassign officer
wardsRouter.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({ message: 'Invalid ward ID' });
      return;
    }

    const ward = await Ward.findById(id);
    if (!ward) {
      res.status(404).json({ message: 'Ward not found' });
      return;
    }

    const { number, name, boundaries, officerId } = req.body as {
      number?: string;
      name?: string;
      boundaries?: unknown;
      officerId?: string | null;
    };

    if (number !== undefined) {
      const trimmedNumber = number.trim();
      if (!trimmedNumber) {
        res.status(400).json({ message: 'Ward number cannot be empty' });
        return;
      }
      const duplicate = await Ward.findOne({ number: trimmedNumber, _id: { $ne: id } });
      if (duplicate) {
        res.status(409).json({ message: 'A ward with this number already exists' });
        return;
      }
      ward.number = trimmedNumber;
    }

    if (name !== undefined) {
      if (!name.trim()) {
        res.status(400).json({ message: 'Ward name cannot be empty' });
        return;
      }
      ward.name = name.trim();
    }

    if (boundaries !== undefined) {
      if (!isValidGeoJsonPolygon(boundaries)) {
        res.status(400).json({ message: 'boundaries must be a valid GeoJSON Polygon' });
        return;
      }
      ward.boundaries = boundaries;
    }

    if (officerId !== undefined) {
      if (officerId === null || officerId === '') {
        ward.officerId = undefined;
      } else {
        if (!mongoose.isValidObjectId(officerId)) {
          res.status(400).json({ message: 'Invalid officerId' });
          return;
        }
        const officer = await User.findOne({ _id: officerId, role: 'ward_officer' });
        if (!officer) {
          res.status(404).json({ message: 'Assigned ward officer not found' });
          return;
        }
        ward.officerId = new mongoose.Types.ObjectId(officerId);
      }
    }

    await ward.save();
    const populated = await ward.populate('officerId', 'name email role');
    res.status(200).json({ ward: populated });
  } catch (error) {
    console.error('Update ward error:', error);
    res.status(500).json({ message: 'Failed to update ward' });
  }
});

// DELETE /api/wards/:id
wardsRouter.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({ message: 'Invalid ward ID' });
      return;
    }

    const ward = await Ward.findById(id).select('_id officerId');
    if (!ward) {
      res.status(404).json({ message: 'Ward not found' });
      return;
    }

    const [complaintCount, officerCount] = await Promise.all([
      Complaint.countDocuments({ wardId: ward._id }),
      User.countDocuments({
        $or: [{ wardId: ward._id }, ...(ward.officerId ? [{ _id: ward.officerId }] : [])],
      }),
    ]);
    if (complaintCount > 0 || officerCount > 0) {
      res.status(409).json({
        message: 'Ward cannot be deleted while it has complaints or assigned officers',
        complaintCount,
        officerCount,
      });
      return;
    }

    await ward.deleteOne();

    res.status(200).json({ message: 'Ward deleted successfully' });
  } catch (error) {
    console.error('Delete ward error:', error);
    res.status(500).json({ message: 'Failed to delete ward' });
  }
});
