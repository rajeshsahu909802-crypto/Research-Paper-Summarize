import React, { useEffect, useState, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Search,
  Upload,
  Trash2,
  RefreshCw,
  ArrowUpRight,
  FileText,
  Link2,
  Filter,
} from 'lucide-react';
import { papersApi } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import ConfirmDialog from '../components/ConfirmDialog';
import { ALL_PAPER_STATUSES, formatDate, isProcessingStatus } from '../utils/formatters';

export default function LibraryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [status, setStatus] = useState(searchParams.get('status') || 'all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [papers, setPapers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const fetchPapers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await papersApi.list({
        search: search.trim() || undefined,
        status: status !== 'all' ? status : undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });
      setPapers(data.papers || []);
    } catch (err) {
      setError(err.message || 'Failed to load your research library.');
    } finally {
      setLoading(false);
    }
  }, [search, status, dateFrom, dateTo]);

  useEffect(() => {
    fetchPapers();
  }, [fetchPapers]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const next = {};
    if (search.trim()) next.search = search.trim();
    if (status !== 'all') next.status = status;
    setSearchParams(next);
    fetchPapers();
  };

  const handleReprocess = async (paperId) => {
    setBusyId(paperId);
    try {
      await papersApi.process(paperId, true);
      await fetchPapers();
    } catch (err) {
      setError(err.message || 'Could not reprocess paper.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget._id);
    try {
      await papersApi.delete(deleteTarget._id);
      setPapers((prev) => prev.filter((p) => p._id !== deleteTarget._id));
      setDeleteTarget(null);
    } catch (err) {
      setError(err.message || 'Failed to delete paper.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900 tracking-tight">My Research Library</h1>
          <p className="text-sm text-slate-600 mt-1">
            Search, filter, inspect, reprocess, and manage your private collection of papers.
          </p>
        </div>
        <Link
          to="/upload"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-sm transition"
        >
          <Upload className="w-4 h-4" />
          Upload / Import Paper
        </Link>
      </div>

      {/* Filters Bar */}
      <form
        onSubmit={handleSearchSubmit}
        className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm grid grid-cols-1 md:grid-cols-12 gap-3"
      >
        <div className="md:col-span-5 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by paper title…"
            className="w-full pl-10 pr-4 py-2 text-sm border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:border-blue-500"
          />
        </div>

        <div className="md:col-span-3 relative">
          <Filter className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:border-blue-500"
          >
            <option value="all">All Statuses</option>
            {ALL_PAPER_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="Uploaded from date"
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:border-blue-500"
          />
        </div>

        <div className="md:col-span-2">
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="Uploaded to date"
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:border-blue-500"
          />
        </div>
      </form>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</div>
      )}

      {/* Paper List */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3 animate-pulse">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-14 bg-slate-100 rounded-xl" />
            ))}
          </div>
        ) : papers.length === 0 ? (
          <div className="p-14 text-center">
            <FileText className="w-10 h-10 text-slate-300 mx-auto" />
            <h2 className="mt-3 text-base font-bold text-navy-900">No matching research papers</h2>
            <p className="mt-1 text-xs text-slate-500">
              Try clearing your filters or upload a new PDF / URL to start summarizing.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 font-semibold">Title</th>
                  <th className="px-5 py-3 font-semibold">Source</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Uploaded</th>
                  <th className="px-5 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {papers.map((paper) => (
                  <tr key={paper._id} className="hover:bg-slate-50/70 transition">
                    <td className="px-5 py-4 max-w-md">
                      <Link
                        to={`/papers/${paper._id}`}
                        className="font-semibold text-navy-900 hover:text-blue-600 line-clamp-1"
                      >
                        {paper.title}
                      </Link>
                      {paper.errorMessage && (
                        <p className="text-xs text-rose-600 mt-0.5 line-clamp-1">{paper.errorMessage}</p>
                      )}
                    </td>
                    <td className="px-5 py-4 text-xs text-slate-600">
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
                    <td className="px-5 py-4">
                      <StatusBadge status={paper.status} />
                    </td>
                    <td className="px-5 py-4 text-xs text-slate-500">{formatDate(paper.createdAt)}</td>
                    <td className="px-5 py-4">
                      <div className="flex items-center justify-end gap-2">
                        <Link
                          to={`/papers/${paper._id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100"
                        >
                          Open <ArrowUpRight className="w-3.5 h-3.5" />
                        </Link>
                        <button
                          type="button"
                          disabled={busyId === paper._id || isProcessingStatus(paper.status)}
                          onClick={() => handleReprocess(paper._id)}
                          title="Reprocess paper"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-blue-700 hover:bg-slate-100 disabled:opacity-40"
                        >
                          <RefreshCw className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === paper._id}
                          onClick={() => setDeleteTarget(paper)}
                          title="Delete paper"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Research Paper?"
        message={`Permanently delete "${deleteTarget?.title || ''}" along with its embeddings, summary, and uploaded PDF file?`}
        confirmLabel="Delete"
        destructive
        loading={busyId === deleteTarget?._id}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
