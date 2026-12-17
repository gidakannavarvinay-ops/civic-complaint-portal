import { Eye, List, Map as MapIcon, UserPlus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CircleMarker, MapContainer, Polygon, Popup, TileLayer } from 'react-leaflet';
import { Link } from 'react-router-dom';
import { apiClient } from '../../api/client.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import type {
  ComplaintCategory,
  ComplaintItem,
  ComplaintPriority,
  ComplaintStatus,
} from '../../types/index.ts';

const STATUS_COLORS: Record<ComplaintStatus, string> = {
  submitted: '#64748b',
  assigned: '#2563eb',
  in_progress: '#d97706',
  resolved: '#059669',
  rejected: '#e11d48',
  escalated: '#dc2626',
};

const ALLOWED_TRANSITIONS: Record<ComplaintStatus, ComplaintStatus[]> = {
  submitted: ['assigned', 'in_progress', 'rejected', 'escalated'],
  assigned: ['in_progress', 'resolved', 'rejected', 'escalated'],
  in_progress: ['resolved', 'rejected', 'escalated'],
  escalated: ['assigned', 'in_progress', 'resolved', 'rejected'],
  resolved: [],
  rejected: [],
};

export function WardComplaints() {
  const { user } = useAuth();
  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('');
  const [priorityFilter, setPriorityFilter] = useState<string>('');
  const [viewMode, setViewMode] = useState<'table' | 'map'>('table');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadComplaints = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (statusFilter) params.set('status', statusFilter);
      if (categoryFilter) params.set('category', categoryFilter);
      if (priorityFilter) params.set('priority', priorityFilter);

      const res = await apiClient.get<{ complaints: ComplaintItem[] }>(
        `/complaints?${params.toString()}`,
      );
      setComplaints(res.data.complaints);
    } catch {
      setError('Failed to load ward complaints.');
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter, categoryFilter, priorityFilter]);

  useEffect(() => {
    void loadComplaints();
  }, [loadComplaints]);

  async function handleStatusChange(complaintId: string, nextStatus: ComplaintStatus) {
    setError(null);
    try {
      await apiClient.put(`/complaints/${complaintId}/status`, { status: nextStatus });
      setComplaints((prev) =>
        prev.map((c) => (c._id === complaintId ? { ...c, status: nextStatus } : c)),
      );
    } catch {
      setError('Failed to update complaint status.');
    }
  }

  async function handleAssignToSelf(complaintId: string) {
    setError(null);
    try {
      const res = await apiClient.post<{ complaint: ComplaintItem }>(
        `/complaints/${complaintId}/assign-self`,
      );
      setComplaints((prev) =>
        prev.map((c) =>
          c._id === complaintId
            ? {
                ...c,
                status: res.data.complaint.status,
                assignedOfficerId: res.data.complaint.assignedOfficerId,
              }
            : c,
        ),
      );
    } catch {
      setError('Failed to assign complaint to yourself.');
    }
  }

  const wardBoundaryRings = useMemo(() => {
    const firstWithBoundary = complaints.find((c) => c.wardId?.boundaries?.coordinates?.length);
    if (!firstWithBoundary?.wardId?.boundaries) {
      return null;
    }
    // Convert GeoJSON [lng, lat] -> Leaflet [lat, lng]
    return firstWithBoundary.wardId.boundaries.coordinates.map((ring) =>
      ring.map(([lng, lat]) => [lat, lng] as [number, number]),
    );
  }, [complaints]);

  const mapCenter = useMemo<[number, number]>(() => {
    const first = complaints[0];
    if (first?.location?.coordinates) {
      return [first.location.coordinates[1], first.location.coordinates[0]];
    }
    if (wardBoundaryRings?.[0]?.[0]) {
      return wardBoundaryRings[0][0];
    }
    return [12.9716, 77.5946];
  }, [complaints, wardBoundaryRings]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Ward Complaints</h1>
          <p className="text-sm text-slate-500">
            Review, self-assign, and update complaints in your assigned ward.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
              viewMode === 'table' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            <span>Table</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('map')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
              viewMode === 'map' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" />
            <span>Map View</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
        >
          <option value="">All Statuses</option>
          {(
            [
              'submitted',
              'assigned',
              'in_progress',
              'resolved',
              'rejected',
              'escalated',
            ] as ComplaintStatus[]
          ).map((s) => (
            <option key={s} value={s}>
              {s.replace('_', ' ')}
            </option>
          ))}
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
        >
          <option value="">All Categories</option>
          {(
            [
              'pothole',
              'streetlight',
              'drainage',
              'garbage',
              'water',
              'other',
            ] as ComplaintCategory[]
          ).map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
        >
          <option value="">All Priorities</option>
          {(['low', 'medium', 'high', 'critical'] as ComplaintPriority[]).map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {viewMode === 'map' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-4 text-xs text-slate-600">
            {Object.entries(STATUS_COLORS).map(([status, color]) => (
              <span key={status} className="inline-flex items-center gap-1.5 capitalize">
                <span className="h-3 w-3 rounded-full" style={{ backgroundColor: color }} />
                {status.replace('_', ' ')}
              </span>
            ))}
          </div>
          <div className="h-[520px] overflow-hidden rounded-xl border border-slate-200 bg-white">
            <MapContainer center={mapCenter} zoom={13} className="h-full w-full">
              <TileLayer
                attribution="&copy; OpenStreetMap contributors"
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              {wardBoundaryRings && (
                <Polygon
                  positions={wardBoundaryRings}
                  pathOptions={{ color: '#1d4ed8', fillOpacity: 0.08, weight: 2 }}
                />
              )}
              {complaints.map((c) => {
                const [lng, lat] = c.location.coordinates;
                const color = STATUS_COLORS[c.status];
                return (
                  <CircleMarker
                    key={c._id}
                    center={[lat, lng]}
                    radius={9}
                    pathOptions={{
                      color: '#ffffff',
                      weight: 2,
                      fillColor: color,
                      fillOpacity: 0.9,
                    }}
                  >
                    <Popup>
                      <div className="space-y-1 text-xs">
                        <p className="font-semibold text-slate-900">{c.title}</p>
                        <p className="capitalize text-slate-600">
                          {c.status.replace('_', ' ')} • {c.priority}
                        </p>
                        <Link
                          to={`/complaints/${c._id}`}
                          className="inline-block font-semibold text-blue-600 hover:underline"
                        >
                          View details
                        </Link>
                      </div>
                    </Popup>
                  </CircleMarker>
                );
              })}
            </MapContainer>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Title</th>
                  <th className="px-5 py-3.5">Category</th>
                  <th className="px-5 py-3.5">Priority</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Assigned</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                      Loading ward complaints...
                    </td>
                  </tr>
                ) : complaints.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                      No complaints match the selected filters.
                    </td>
                  </tr>
                ) : (
                  complaints.map((c) => {
                    const nextOptions = ALLOWED_TRANSITIONS[c.status];
                    const isAssignedToMe = c.assignedOfficerId?._id === user?.id;
                    return (
                      <tr key={c._id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-4 font-medium text-slate-900">{c.title}</td>
                        <td className="px-5 py-4 capitalize text-slate-600">{c.category}</td>
                        <td className="px-5 py-4 capitalize text-slate-600">{c.priority}</td>
                        <td className="px-5 py-4">
                          <select
                            value={c.status}
                            disabled={nextOptions.length === 0}
                            onChange={(e) =>
                              void handleStatusChange(c._id, e.target.value as ComplaintStatus)
                            }
                            className="rounded-md border border-slate-300 px-2.5 py-1 text-xs capitalize disabled:bg-slate-100"
                          >
                            <option value={c.status}>{c.status.replace('_', ' ')}</option>
                            {nextOptions.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt.replace('_', ' ')}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-5 py-4 text-xs text-slate-600">
                          {c.assignedOfficerId?.name ?? 'Unassigned'}
                        </td>
                        <td className="px-5 py-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            {!isAssignedToMe && (
                              <button
                                type="button"
                                onClick={() => void handleAssignToSelf(c._id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
                              >
                                <UserPlus className="h-3.5 w-3.5" />
                                <span>Assign to me</span>
                              </button>
                            )}
                            <Link
                              to={`/complaints/${c._id}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>View</span>
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
