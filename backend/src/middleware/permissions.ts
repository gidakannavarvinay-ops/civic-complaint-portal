import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '../models/User.js';
import { User } from '../models/User.js';
import { Ward } from '../models/Ward.js';

export type PermissionAction =
  | 'create_complaint'
  | 'view_own_complaints'
  | 'view_ward_complaints'
  | 'update_complaint_status'
  | 'reassign_complaint'
  | 'manage_wards'
  | 'manage_users'
  | 'view_analytics';

export interface PermissionResource {
  wardId?: string;
  ownerId?: string;
}

export type PermissionResourceResolver =
  | PermissionResource
  | ((req: Request) => Promise<PermissionResource | null> | PermissionResource | null);

interface PermissionRule {
  roles: readonly UserRole[];
  ownWardOnly?: boolean;
  ownResourceOnly?: boolean;
}

export const PERMISSION_MATRIX: Record<PermissionAction, PermissionRule> = {
  create_complaint: {
    roles: ['citizen', 'admin'],
  },
  view_own_complaints: {
    roles: ['citizen', 'admin'],
    ownResourceOnly: true,
  },
  view_ward_complaints: {
    roles: ['ward_officer', 'admin'],
    ownWardOnly: true,
  },
  update_complaint_status: {
    roles: ['ward_officer', 'admin'],
    ownWardOnly: true,
  },
  reassign_complaint: {
    roles: ['admin'],
  },
  manage_wards: {
    roles: ['admin'],
  },
  manage_users: {
    roles: ['admin'],
  },
  view_analytics: {
    roles: ['ward_officer', 'admin'],
    ownWardOnly: true,
  },
};

export function hasPermission(role: UserRole, action: PermissionAction): boolean {
  return PERMISSION_MATRIX[action].roles.includes(role);
}

async function isOfficerAssignedToWard(officerId: string, wardId: string): Promise<boolean> {
  const [ward, officer] = await Promise.all([
    Ward.findOne({ _id: wardId, officerId }).select('_id'),
    User.findById(officerId).select('wardId'),
  ]);

  if (ward) {
    return true;
  }
  return officer?.wardId?.toString() === wardId;
}

export function requirePermission(action: PermissionAction, resource?: PermissionResourceResolver) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      res.status(401).json({ message: 'Authentication required' });
      return;
    }

    const rule = PERMISSION_MATRIX[action];
    if (!rule.roles.includes(req.user.role)) {
      res.status(403).json({ message: `Forbidden: insufficient permissions for ${action}` });
      return;
    }

    if (req.user.role === 'admin' || !resource) {
      next();
      return;
    }

    try {
      const resolved = typeof resource === 'function' ? await resource(req) : resource;
      if (!resolved) {
        next();
        return;
      }

      if (rule.ownResourceOnly && req.user.role === 'citizen' && resolved.ownerId) {
        if (resolved.ownerId !== req.user.id) {
          res.status(403).json({ message: 'Forbidden: you can only access your own resources' });
          return;
        }
      }

      if (rule.ownWardOnly && req.user.role === 'ward_officer' && resolved.wardId) {
        const assigned = await isOfficerAssignedToWard(req.user.id, resolved.wardId);
        if (!assigned) {
          res.status(403).json({ message: 'Forbidden: action restricted to your assigned ward' });
          return;
        }
      }

      next();
    } catch (error) {
      console.error('Permission check error:', error);
      res.status(500).json({ message: 'Failed to verify permissions' });
    }
  };
}
