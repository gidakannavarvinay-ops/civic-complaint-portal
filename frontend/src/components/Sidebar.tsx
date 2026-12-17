import {
  AlertTriangle,
  BarChart3,
  ClipboardList,
  FilePlus2,
  MapPin,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.tsx';
import type { UserRole } from '../types/index.ts';

interface NavItem {
  label: string;
  to: string;
  icon: typeof ClipboardList;
}

const NAV_BY_ROLE: Record<UserRole, NavItem[]> = {
  citizen: [
    { label: 'My Complaints', to: '/my-complaints', icon: ClipboardList },
    { label: 'File Complaint', to: '/file-complaint', icon: FilePlus2 },
  ],
  ward_officer: [{ label: 'Ward Complaints', to: '/ward-complaints', icon: ClipboardList }],
  admin: [
    { label: 'Admin Dashboard', to: '/admin', icon: ShieldCheck },
    { label: 'Analytics', to: '/admin/analytics', icon: BarChart3 },
    { label: 'Escalated', to: '/admin/escalated', icon: AlertTriangle },
    { label: 'Wards', to: '/admin/wards', icon: MapPin },
    { label: 'Users', to: '/admin/users', icon: Users },
  ],
};

export function Sidebar() {
  const { user } = useAuth();
  if (!user) {
    return null;
  }

  const items = NAV_BY_ROLE[user.role];

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-slate-200 bg-slate-900 text-slate-100">
      <div className="flex h-16 items-center gap-2 border-b border-slate-800 px-6">
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">
          CC
        </span>
        <span className="text-base font-semibold tracking-tight">Civic Portal</span>
      </div>

      <nav className="flex-1 space-y-1 p-4">
        <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
          {user.role.replace('_', ' ')}
        </p>
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </aside>
  );
}
