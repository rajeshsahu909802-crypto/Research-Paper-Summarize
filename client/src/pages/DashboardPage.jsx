import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Upload,
  ArrowUpRight,
  Clock,
  RefreshCw,
  Link2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { dashboardApi } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import { formatDate, formatDateTime } from '../utils/formatters';

export default function DashboardPage() {
  const [stats, setStats] = useState(null);
  const [recent, setRecent] = useState({ recentPapers: [], recentActivity: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterText, setFilterText] = useState('');

  const loadDashboard = async () => {
    setLoading(true);
    setError('');
    try {
      const [statsRes, recentRes] = await Promise.all([
        dashboardApi.getStats(),
        dashboardApi.getRecent(),
      ]);
      setStats(statsRes);
      setRecent(recentRes);
    } catch (err) {
      setError(err.message || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const filteredPapers = (recent.recentPapers || []).filter((p) =>
    p.title.toLowerCase().includes(filterText.trim().toLowerCase())
  );

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-9 w-56 bg-slate-200 rounded-xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white rounded-2xl border border-slate-200" />
          ))}
        </div>
        <div className="h-72 bg-white rounded-2xl border border-slate-200" />
      </div>
    );
  }

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900 tracking-tight">Research Dashboard</h1>
          <p className="text-sm text-slate-600 mt-1">
            Live summary analytics, verification metrics, and recent papers from your account.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={loadDashboard}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
          <Link
            to="/upload"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-sm transition"
          >
            <Upload className="w-4 h-4" />
            Upload New Paper
          </Link>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      )}

      {/* KPI Cards (100% Real DB Stats) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {[
          {
            label: 'Total Uploaded Papers',
            value: stats?.totalUploaded ?? 0,
            icon: FileText,
            style: 'bg-blue-50 text-blue-600',
          },
          {
            label: 'Successfully Summarized',
            value: stats?.successfullySummarized ?? 0,
            icon: CheckCircle2,
            style: 'bg-emerald-50 text-emerald-600',
          },
          {
            label: 'Needs Manual Review',
            value: stats?.needsManualReview ?? 0,
            icon: AlertTriangle,
            style: 'bg-amber-50 text-amber-600',
          },
          {
            label: 'Evidence Verification Rate',
            value: `${stats?.evidenceVerificationRate ?? 0}%`,
            icon: ShieldCheck,
            style: 'bg-violet-50 text-violet-600',
          },
        ].map(({ label, value, icon: Icon, style }) => (
          <div
            key={label}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex items-start justify-between"
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
              <p className="mt-2 text-3xl font-extrabold text-navy-900">{value}</p>
            </div>
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${style}`}>
              <Icon className="w-5 h-5" />
            </div>
          </div>
        ))}
      </div>

      {/* Analytics + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <h2 className="text-base font-bold text-navy-900">Processing Status Breakdown</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Distribution of your uploaded research papers by current pipeline outcome.
          </p>

          <div className="mt-5 h-64">
            {stats?.totalUploaded > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.statusBreakdown || []} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="value" name="Papers" fill="#2563eb" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center bg-slate-50 rounded-xl border border-dashed border-slate-200 p-6">
                <FileText className="w-8 h-8 text-slate-400" />
                <p className="mt-2 text-sm font-semibold text-slate-700">No analytics yet</p>
                <p className="text-xs text-slate-500 mt-1">
                  Upload a research PDF or import a paper URL to see real processing metrics.
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col">
          <h2 className="text-base font-bold text-navy-900">Recent Activity</h2>
          <p className="text-xs text-slate-500 mt-0.5">Latest extraction and verification events.</p>

          <div className="mt-4 space-y-3 flex-1 overflow-y-auto max-h-64">
            {recent.recentActivity?.length ? (
              recent.recentActivity.map((act, idx) => (
                <Link
                  key={`${act.paperId}-${idx}`}
                  to={`/papers/${act.paperId}`}
                  className="block p-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-100 transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-navy-900 truncate">{act.title}</span>
                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </div>
                  <p className="text-xs text-slate-600 mt-1 line-clamp-2">{act.message}</p>
                  <p className="text-[11px] text-slate-400 mt-1">{formatDateTime(act.timestamp)}</p>
                </Link>
              ))
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-500 py-10">
                No recent activity recorded yet.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Papers Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-navy-900">Recent Research Papers</h2>
            <p className="text-xs text-slate-500">Quick access to your latest uploads and URL imports.</p>
          </div>
          <div className="flex items-center gap-3">
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter recent papers…"
              className="px-3.5 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:border-blue-500"
            />
            <Link to="/library" className="text-xs font-semibold text-blue-600 hover:text-blue-700">
              View All →
            </Link>
          </div>
        </div>

        {filteredPapers.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="w-10 h-10 text-slate-300 mx-auto" />
            <h3 className="mt-3 text-sm font-bold text-navy-900">No research papers found</h3>
            <p className="mt-1 text-xs text-slate-500">
              Upload your first PDF or import a paper from a URL to generate an evidence-backed summary.
            </p>
            <Link
              to="/upload"
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Paper
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 font-semibold">Paper Title</th>
                  <th className="px-5 py-3 font-semibold">Source</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Uploaded</th>
                  <th className="px-5 py-3 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPapers.map((paper) => (
                  <tr key={paper._id} className="hover:bg-slate-50/80 transition">
                    <td className="px-5 py-3.5 font-semibold text-navy-900 max-w-md truncate">
                      {paper.title}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600">
                      {paper.sourceType === 'pdf_upload' ? (
                        <span className="inline-flex items-center gap-1">
                          <FileText className="w-3.5 h-3.5 text-slate-400" /> PDF
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-blue-600">
                          <Link2 className="w-3.5 h-3.5" /> URL
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={paper.status} />
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500">{formatDate(paper.createdAt)}</td>
                    <td className="px-5 py-3.5 text-right">
                      <Link
                        to={`/papers/${paper._id}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800"
                      >
                        Open
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
