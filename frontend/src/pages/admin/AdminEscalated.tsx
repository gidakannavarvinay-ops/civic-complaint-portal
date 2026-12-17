import { AlertTriangle, Eye } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiClient } from '../../api/client.ts';
import type { ComplaintItem } from '../../types/index.ts';

interface OfficerOption {
  _id: string;
  name: string;
  email: string;
}

export function AdminEscalated() {
  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [officers, setOfficers] = useState<OfficerOption[]>([]);
  const [selectedOfficer, setSelectedOfficer] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const [complaintsRes, officersRes] = await Promise.all([
        apiClient.get<{ complaints: ComplaintItem[] }>('/complaints?status=escalated&limit=50'),
        apiClient.get<{ users: OfficerOption[] }>('/admin/users?role=ward_officer&limit=100'),
      ]);
      setComplaints(complaintsRes.data.complaints);
      setOfficers(officersRes.data.users);
    } catch {
      setError('Failed to load escalated complaints.');
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleReassign(complaintId: string) {
    const officerId = selectedOfficer[complaintId];
    if (!officerId) {
      return;
    }
    setError(null);
    try {
      await apiClient.post(`/complaints/${complaintId}/assign`, { officerId });
      await loadData();
    } catch {
      setError('Failed to reassign complaint.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-red-100 text-red-700">
          <AlertTriangle className="h-5 w-5" />
        </span>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Escalated Complaints</h1>
          <p className="text-sm text-slate-500">
            High-priority SLA breaches requiring immediate officer reassignment.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="space-y-4">
        {complaints.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No escalated complaints at the moment.
          </div>
        ) : (
          complaints.map((c) => (
            <div
              key={c._id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-red-200 bg-white p-5 shadow-sm"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold uppercase text-red-700">
                    {c.priority}
                  </span>
                  <h2 className="text-base font-semibold text-slate-900">{c.title}</h2>
                </div>
                <p className="text-xs text-slate-500">
                  {c.wardId ? `Ward ${c.wardId.number} (${c.wardId.name})` : 'No ward'} •{' '}
                  {c.slaDeadline
                    ? `SLA deadline: ${new Date(c.slaDeadline).toLocaleString()}`
                    : 'No SLA'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedOfficer[c._id] ?? c.assignedOfficerId?._id ?? ''}
                  onChange={(e) =>
                    setSelectedOfficer((prev) => ({ ...prev, [c._id]: e.target.value }))
                  }
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                >
                  <option value="">Select officer...</option>
                  {officers.map((o) => (
                    <option key={o._id} value={o._id}>
                      {o.name}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => void handleReassign(c._id)}
                  className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                >
                  Reassign
                </button>

                <Link
                  to={`/complaints/${c._id}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>View</span>
                </Link>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
