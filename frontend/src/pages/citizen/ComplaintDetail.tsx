import { ArrowLeft, Clock, Mail, Phone, UserCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiClient } from '../../api/client.ts';
import type { ComplaintItem } from '../../types/index.ts';

const API_ORIGIN = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api').replace(
  /\/api\/?$/,
  '',
);

function resolvePhotoUrl(url: string): string {
  if (url.startsWith('http://') || url.startsWith('https://')) {
    return url;
  }
  return `${API_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`;
}

function formatSlaCountdown(
  slaDeadline?: string,
  status?: string,
  nowMs = Date.now(),
): {
  label: string;
  breached: boolean;
} {
  if (status === 'resolved') {
    return { label: 'Resolved', breached: false };
  }
  if (!slaDeadline) {
    return { label: 'No SLA set', breached: false };
  }

  const diffMs = new Date(slaDeadline).getTime() - nowMs;
  const absMinutes = Math.floor(Math.abs(diffMs) / (1000 * 60));
  const hours = Math.floor(absMinutes / 60);
  const minutes = absMinutes % 60;

  if (diffMs < 0) {
    return { label: `SLA Breached by ${hours}h ${minutes}m`, breached: true };
  }
  return { label: `${hours}h ${minutes}m remaining`, breached: false };
}

export function ComplaintDetail() {
  const { id } = useParams<{ id: string }>();
  const [complaint, setComplaint] = useState<ComplaintItem | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    async function loadComplaint() {
      if (!id) {
        return;
      }
      setIsLoading(true);
      setError(null);
      try {
        const res = await apiClient.get<{ complaint: ComplaintItem }>(`/complaints/${id}`);
        if (active) {
          setComplaint(res.data.complaint);
        }
      } catch {
        if (active) {
          setError('Unable to load complaint details.');
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }
    void loadComplaint();
    return () => {
      active = false;
    };
  }, [id]);

  if (isLoading) {
    return <div className="py-12 text-center text-sm text-slate-500">Loading complaint...</div>;
  }

  if (error || !complaint) {
    return (
      <div className="space-y-4">
        <Link
          to="/my-complaints"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-700"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to My Complaints</span>
        </Link>
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error ?? 'Complaint not found'}
        </div>
      </div>
    );
  }

  const sla = formatSlaCountdown(complaint.slaDeadline, complaint.status, nowMs);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link
        to="/my-complaints"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-700"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Back to My Complaints</span>
      </Link>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{complaint.title}</h1>
            <p className="mt-1 text-sm text-slate-500">
              {complaint.address}
              {complaint.wardId
                ? ` • Ward ${complaint.wardId.number} (${complaint.wardId.name})`
                : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold capitalize text-slate-700">
              {complaint.status.replace('_', ' ')}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                sla.breached ? 'bg-red-100 text-red-700' : 'bg-blue-50 text-blue-700'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>{sla.label}</span>
            </span>
          </div>
        </div>

        <p className="mt-4 whitespace-pre-line text-sm text-slate-700">{complaint.description}</p>

        <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-500">
          <span>
            Category: <strong className="capitalize text-slate-700">{complaint.category}</strong>
          </span>
          <span>
            Priority: <strong className="capitalize text-slate-700">{complaint.priority}</strong>
          </span>
          <span>
            Submitted:{' '}
            <strong className="text-slate-700">
              {new Date(complaint.createdAt).toLocaleString()}
            </strong>
          </span>
        </div>
      </div>

      {complaint.assignedOfficerId && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <UserCheck className="h-4 w-4 text-blue-600" />
            <span>Assigned Ward Officer</span>
          </h2>
          <div className="mt-3 flex flex-wrap gap-6 text-sm text-slate-700">
            <span className="font-medium">{complaint.assignedOfficerId.name}</span>
            <span className="inline-flex items-center gap-1.5 text-slate-600">
              <Mail className="h-4 w-4" />
              {complaint.assignedOfficerId.email}
            </span>
            {complaint.assignedOfficerId.phone && (
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <Phone className="h-4 w-4" />
                {complaint.assignedOfficerId.phone}
              </span>
            )}
          </div>
        </div>
      )}

      {complaint.photos.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">Photos</h2>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {complaint.photos.map((photo, index) => {
              const resolved = resolvePhotoUrl(photo);
              return (
                <a
                  key={`${photo}-${index}`}
                  href={resolved}
                  target="_blank"
                  rel="noreferrer"
                  className="overflow-hidden rounded-xl border border-slate-200"
                >
                  <img
                    src={resolved}
                    alt={`Complaint evidence ${index + 1}`}
                    className="h-40 w-full object-cover transition-transform hover:scale-105"
                  />
                </a>
              );
            })}
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Timeline</h2>
        {complaint.timeline.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No timeline events recorded yet.</p>
        ) : (
          <ol className="mt-4 space-y-4 border-l-2 border-slate-200 pl-4">
            {complaint.timeline.map((entry, idx) => (
              <li key={`${entry.createdAt}-${idx}`} className="relative">
                <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-blue-600" />
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900">{entry.action}</p>
                  <span className="text-xs text-slate-500">
                    {new Date(entry.createdAt).toLocaleString()}
                  </span>
                </div>
                {entry.actorId && (
                  <p className="text-xs text-slate-500">
                    By {entry.actorId.name} ({entry.actorId.role.replace('_', ' ')})
                  </p>
                )}
                {entry.comment && <p className="mt-1 text-xs text-slate-700">{entry.comment}</p>}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
