import { Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../../api/client.ts';
import type { UserRole } from '../../types/index.ts';

interface AdminUserRow {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  wardId?: { _id: string; number: string; name: string } | null;
}

interface WardOption {
  _id: string;
  number: string;
  name: string;
}

export function AdminUsers() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [wards, setWards] = useState<WardOption[]>([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (search.trim()) params.set('search', search.trim());
      if (roleFilter) params.set('role', roleFilter);

      const [usersRes, wardsRes] = await Promise.all([
        apiClient.get<{ users: AdminUserRow[] }>(`/admin/users?${params.toString()}`),
        apiClient.get<{ wards: WardOption[] }>('/wards'),
      ]);
      setUsers(usersRes.data.users);
      setWards(wardsRes.data.wards);
    } catch {
      setError('Failed to load users.');
    } finally {
      setIsLoading(false);
    }
  }, [search, roleFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
    }, 250);
    return () => clearTimeout(timer);
  }, [loadData]);

  async function updateUser(
    userId: string,
    payload: { role?: UserRole; wardId?: string | null; isActive?: boolean },
  ) {
    setError(null);
    try {
      const res = await apiClient.put<{ user: AdminUserRow }>(`/admin/users/${userId}`, payload);
      setUsers((prev) => prev.map((u) => (u._id === userId ? res.data.user : u)));
    } catch {
      setError('Failed to update user.');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">User Management</h1>
        <p className="text-sm text-slate-500">Manage user roles, ward assignments, and access.</p>
      </div>

      <div className="flex flex-wrap gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative min-w-64 flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or email..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">All Roles</option>
          <option value="citizen">Citizen</option>
          <option value="ward_officer">Ward Officer</option>
          <option value="admin">Admin</option>
        </select>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3.5">User</th>
                <th className="px-5 py-3.5">Role</th>
                <th className="px-5 py-3.5">Ward</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                    Loading users...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                    No users found.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u._id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-4">
                      <p className="font-medium text-slate-900">{u.name}</p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="px-5 py-4">
                      <select
                        value={u.role}
                        onChange={(e) =>
                          void updateUser(u._id, { role: e.target.value as UserRole })
                        }
                        className="rounded-md border border-slate-300 px-2.5 py-1 text-xs"
                      >
                        <option value="citizen">citizen</option>
                        <option value="ward_officer">ward_officer</option>
                        <option value="admin">admin</option>
                      </select>
                    </td>
                    <td className="px-5 py-4">
                      <select
                        value={u.wardId?._id ?? ''}
                        onChange={(e) => void updateUser(u._id, { wardId: e.target.value || null })}
                        className="rounded-md border border-slate-300 px-2.5 py-1 text-xs"
                      >
                        <option value="">Unassigned</option>
                        {wards.map((w) => (
                          <option key={w._id} value={w._id}>
                            Ward {w.number} - {w.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          u.isActive
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {u.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => void updateUser(u._id, { isActive: !u.isActive })}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                          u.isActive
                            ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                            : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                        }`}
                      >
                        {u.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
