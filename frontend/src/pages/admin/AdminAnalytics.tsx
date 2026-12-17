import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiClient } from '../../api/client.ts';

interface AnalyticsData {
  totalComplaints: number;
  escalatedCount: number;
  avgResolutionTimeHours: number;
  slaBreachRate: number;
  byCategory: Array<{ _id: string; count: number }>;
  byDate: Array<{ _id: string; count: number }>;
  byWard: Array<{ wardNumber?: string; wardName?: string; count: number }>;
}

interface OfficerPerf {
  officerId: string;
  name: string;
  email: string;
  totalAssigned: number;
  resolvedCount: number;
  overdueCount: number;
  avgResolutionTimeHours: number;
}

export function AdminAnalytics() {
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [officers, setOfficers] = useState<OfficerPerf[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const [analyticsRes, perfRes] = await Promise.all([
          apiClient.get<AnalyticsData>('/admin/analytics'),
          apiClient.get<{ officers: OfficerPerf[] }>('/admin/analytics/officer-performance'),
        ]);
        setAnalytics(analyticsRes.data);
        setOfficers(perfRes.data.officers);
      } catch {
        setError('Failed to load analytics data.');
      }
    }
    void load();
  }, []);

  if (error) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        {error}
      </div>
    );
  }

  if (!analytics) {
    return <div className="py-12 text-center text-sm text-slate-500">Loading analytics...</div>;
  }

  const slaData = [
    { name: 'Compliant', value: Math.max(0, 100 - analytics.slaBreachRate), color: '#059669' },
    { name: 'Breached', value: analytics.slaBreachRate, color: '#dc2626' },
  ];

  const wardChartData = analytics.byWard.map((w) => ({
    name: w.wardNumber ? `Ward ${w.wardNumber}` : 'Unassigned',
    count: w.count,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Analytics &amp; Performance</h1>
        <p className="text-sm text-slate-500">
          Complaint trends, ward distribution, SLA compliance, and officer leaderboard.
        </p>
      </div>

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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-sm font-semibold text-slate-900">Complaints Over Time</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics.byDate}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="_id" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area type="monotone" dataKey="count" stroke="#2563eb" fill="#93c5fd" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-sm font-semibold text-slate-900">SLA Compliance</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={slaData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  label
                >
                  {slaData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-sm font-semibold text-slate-900">By Category</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.byCategory}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="_id" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#2563eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-sm font-semibold text-slate-900">By Ward</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={wardChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0f766e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">Officer Leaderboard</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-6 py-3">Officer</th>
                <th className="px-6 py-3">Assigned</th>
                <th className="px-6 py-3">Resolved</th>
                <th className="px-6 py-3">Overdue</th>
                <th className="px-6 py-3">Avg Resolution (hrs)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {officers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-500">
                    No officer performance metrics available yet.
                  </td>
                </tr>
              ) : (
                officers.map((o) => (
                  <tr key={o.officerId}>
                    <td className="px-6 py-3.5">
                      <p className="font-medium text-slate-900">{o.name}</p>
                      <p className="text-xs text-slate-500">{o.email}</p>
                    </td>
                    <td className="px-6 py-3.5 text-slate-700">{o.totalAssigned}</td>
                    <td className="px-6 py-3.5 font-semibold text-emerald-700">
                      {o.resolvedCount}
                    </td>
                    <td className="px-6 py-3.5 font-semibold text-red-600">{o.overdueCount}</td>
                    <td className="px-6 py-3.5 text-slate-700">{o.avgResolutionTimeHours}</td>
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
