import { useEffect, useState } from 'react';
import { apiClient } from '../api/client.ts';

interface AdminAnalytics {
  totalComplaints: number;
  escalatedCount: number;
  avgResolutionTimeHours: number;
  slaBreachRate: number;
}

export function MyComplaintsPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">My Complaints</h1>
      <p className="text-sm text-slate-600">
        View your submitted civic complaints, SLA deadlines, and resolution timeline.
      </p>
    </div>
  );
}

export function WardComplaintsPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">Ward Complaints</h1>
      <p className="text-sm text-slate-600">
        Manage and update complaint statuses for your assigned ward.
      </p>
    </div>
  );
}

export function AdminDashboardPage() {
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);

  useEffect(() => {
    void apiClient
      .get<AdminAnalytics>('/admin/analytics')
      .then((res) => setAnalytics(res.data))
      .catch(() => setAnalytics(null));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Admin Dashboard</h1>
        <p className="text-sm text-slate-600">
          System-wide complaint overview, escalations, wards, and user management.
        </p>
      </div>

      {analytics && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium uppercase text-slate-500">Total Complaints</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">{analytics.totalComplaints}</p>
          </div>
          <div className="rounded-xl border border-red-200 bg-red-50 p-5">
            <p className="text-xs font-medium uppercase text-red-700">Escalated</p>
            <p className="mt-2 text-2xl font-bold text-red-700">{analytics.escalatedCount}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium uppercase text-slate-500">Avg Resolution (hrs)</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {analytics.avgResolutionTimeHours}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium uppercase text-slate-500">SLA Breach Rate</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">{analytics.slaBreachRate}%</p>
          </div>
        </div>
      )}
    </div>
  );
}
