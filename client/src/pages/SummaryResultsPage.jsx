import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Download,
  FileDown,
  Copy,
  Check,
  ExternalLink,
  Trash2,
  RefreshCw,
  AlertTriangle,
  ShieldCheck,
  BookOpen,
  Quote,
  FileText,
  ChevronDown,
  ChevronUp,
  Link2,
} from 'lucide-react';
import { papersApi, summariesApi } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import ConfirmDialog from '../components/ConfirmDialog';
import { isProcessingStatus, formatDate } from '../utils/formatters';

export default function SummaryResultsPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [paper, setPaper] = useState(null);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [viewerMode, setViewerMode] = useState('pdf'); // 'pdf' | 'text'
  const [activePage, setActivePage] = useState(1);
  const [highlightedQuote, setHighlightedQuote] = useState('');
  const [copied, setCopied] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [showAttempts, setShowAttempts] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const data = await summariesApi.get(id);
      setPaper(data.paper);
      setSummary(data.summary);
      if (data.paper?.sourceType === 'url_html') {
        setViewerMode('text');
      }
      setError('');
    } catch (err) {
      setError(err.message || 'Failed to load paper summary.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Auto-poll if still processing
  useEffect(() => {
    if (!paper || !isProcessingStatus(paper.status)) return undefined;
    const timer = setInterval(loadData, 2500);
    return () => clearInterval(timer);
  }, [paper, loadData]);

  const handleJumpToEvidence = (ev) => {
    const targetPage = ev.matchedPage || ev.page || 1;
    setActivePage(targetPage);
    setHighlightedQuote(ev.quote || '');
    if (paper?.sourceType === 'url_html') {
      setViewerMode('text');
    }
  };

  const handleCopySummary = async () => {
    if (!summary || !paper) return;
    const text = [
      `${paper.title}`,
      '',
      `1. Objective: ${summary.objective}`,
      '',
      `2. Methodology: ${summary.methodology}`,
      '',
      `3. Findings:\n${(summary.findings || []).map((f) => `- ${f}`).join('\n')}`,
      '',
      `4. Limitations:\n${(summary.limitations || []).map((l) => `- [${l.sourceType === 'inferred' ? 'Inferred' : 'Author-Stated'}] ${l.text}`).join('\n')}`,
      '',
      `5. Key Takeaways:\n${(summary.takeaways || []).map((t, i) => `${i + 1}. ${t}`).join('\n')}`,
    ].join('\n');

    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = async (format) => {
    try {
      setActionBusy(true);
      const blob = await summariesApi.exportBlob(id, format);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      const ext = format === 'pdf' ? 'pdf' : format === 'json' ? 'json' : 'md';
      a.href = url;
      a.download = `${(paper?.title || 'summary').replace(/[^a-z0-9-_]+/gi, '_').slice(0, 50)}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message || `Failed to export ${format}.`);
    } finally {
      setActionBusy(false);
    }
  };

  const handleRegenerate = async () => {
    try {
      setActionBusy(true);
      await summariesApi.regenerate(id);
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to regenerate summary.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleDelete = async () => {
    try {
      setActionBusy(true);
      await papersApi.delete(id);
      navigate('/library', { replace: true });
    } catch (err) {
      setError(err.message || 'Failed to delete paper.');
      setDeleteOpen(false);
    } finally {
      setActionBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-10 w-2/3 bg-slate-200 rounded-xl" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 h-[620px] bg-white rounded-2xl border border-slate-200" />
          <div className="lg:col-span-7 h-[620px] bg-white rounded-2xl border border-slate-200" />
        </div>
      </div>
    );
  }

  if (error && !paper) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center max-w-lg mx-auto">
        <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
        <h2 className="mt-3 text-lg font-bold text-navy-900">Unable to load paper</h2>
        <p className="mt-1 text-sm text-slate-600">{error}</p>
        <Link
          to="/library"
          className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-navy-900 text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Library
        </Link>
      </div>
    );
  }

  const authorLimitations = (summary?.limitations || []).filter((l) => l.sourceType !== 'inferred');
  const inferredLimitations = (summary?.limitations || []).filter((l) => l.sourceType === 'inferred');
  const pdfStreamUrl = paper?.sourceType !== 'url_html' ? `${papersApi.getPdfStreamUrl(id)}#page=${activePage}` : null;
  const activePageData = (paper?.pages || []).find((p) => p.pageNumber === activePage) || paper?.pages?.[0];

  return (
    <div className="space-y-6">
      {/* Top Action Header */}
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <Link
            to="/library"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-navy-900"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Research Library
          </Link>
          <h1 className="text-2xl font-extrabold text-navy-900 tracking-tight break-words">{paper?.title}</h1>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <span>
              <strong>Authors:</strong> {paper?.authors?.length ? paper.authors.join(', ') : 'Not stated'}
            </span>
            <span>·</span>
            <span>
              <strong>Uploaded:</strong> {formatDate(paper?.createdAt)}
            </span>
            {paper?.pageCount > 0 && (
              <>
                <span>·</span>
                <span>{paper.pageCount} pages</span>
              </>
            )}
            {paper?.sourceUrl && (
              <>
                <span>·</span>
                <a
                  href={paper.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                >
                  <Link2 className="w-3.5 h-3.5" /> Source URL
                </a>
              </>
            )}
            <StatusBadge status={paper?.status} />
          </div>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={!summary}
            onClick={handleCopySummary}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy Summary'}
          </button>

          <button
            type="button"
            disabled={!summary || actionBusy}
            onClick={() => handleDownload('markdown')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            Download Summary
          </button>

          <button
            type="button"
            disabled={!summary || actionBusy}
            onClick={() => handleDownload('pdf')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40"
          >
            <FileDown className="w-3.5 h-3.5" />
            Export to PDF
          </button>

          {pdfStreamUrl && (
            <a
              href={pdfStreamUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              View Original PDF
            </a>
          )}

          <button
            type="button"
            disabled={actionBusy || isProcessingStatus(paper?.status)}
            onClick={handleRegenerate}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Reprocess
          </button>

          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete Paper
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</div>
      )}

      {/* Split Pane: Left PDF/Text Viewer + Right Summary & Evidence */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Pane: Document Viewer */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden lg:sticky lg:top-20">
          <div className="px-4 py-3 bg-navy-900 text-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <BookOpen className="w-4 h-4 text-blue-400" />
              Source Document · Page {activePage}
              {paper?.pageCount ? ` / ${paper.pageCount}` : ''}
            </div>

            <div className="flex items-center gap-1">
              {pdfStreamUrl && (
                <button
                  type="button"
                  onClick={() => setViewerMode('pdf')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                    viewerMode === 'pdf' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  PDF
                </button>
              )}
              <button
                type="button"
                onClick={() => setViewerMode('text')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                  viewerMode === 'text' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                Extracted Text
              </button>
            </div>
          </div>

          {/* Page Navigation Bar */}
          {paper?.pageCount > 1 && (
            <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
              <button
                type="button"
                disabled={activePage <= 1}
                onClick={() => setActivePage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-semibold disabled:opacity-40"
              >
                Prev Page
              </button>
              <span className="text-slate-600 font-medium">
                Page {activePage} of {paper.pageCount}
              </span>
              <button
                type="button"
                disabled={activePage >= paper.pageCount}
                onClick={() => setActivePage((p) => Math.min(paper.pageCount, p + 1))}
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-semibold disabled:opacity-40"
              >
                Next Page
              </button>
            </div>
          )}

          {viewerMode === 'pdf' && pdfStreamUrl ? (
            <iframe
              key={pdfStreamUrl}
              title={paper.title}
              src={pdfStreamUrl}
              className="w-full h-[680px] bg-slate-100"
            />
          ) : (
            <div className="p-4 h-[680px] overflow-y-auto space-y-3 bg-slate-50">
              {highlightedQuote && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  <strong>Locating Evidence Quote:</strong> “{highlightedQuote}”
                </div>
              )}
              {activePageData ? (
                <div className="bg-white p-4 rounded-xl border border-slate-200 text-xs text-slate-700 leading-relaxed whitespace-pre-wrap font-mono">
                  {activePageData.text}
                </div>
              ) : (
                <p className="text-xs text-slate-500 text-center py-12">
                  Extracted text will appear here once document extraction completes.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Right Pane: Structured Summary & Evidence */}
        <div className="lg:col-span-7 space-y-5">
          {!summary ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
              <FileText className="w-10 h-10 text-blue-500 mx-auto" />
              <h2 className="mt-3 text-lg font-bold text-navy-900">{paper?.status}</h2>
              <p className="mt-1 text-sm text-slate-600">{paper?.statusMessage}</p>
              {paper?.errorMessage && (
                <p className="mt-3 p-3 rounded-xl bg-rose-50 text-rose-700 text-xs">{paper.errorMessage}</p>
              )}
            </div>
          ) : (
            <>
              {/* Verification Status & Warnings */}
              {summary.needsReview || summary.warnings?.length > 0 ? (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    Verification Warning — Human Review Recommended
                  </div>
                  <ul className="list-disc pl-5 text-xs space-y-1">
                    {summary.warnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-sm font-semibold">
                    <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                    All claims and quotations verified against extracted source text.
                  </div>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-white border border-emerald-200">
                    {summary.attempts} validation {summary.attempts === 1 ? 'pass' : 'passes'}
                  </span>
                </div>
              )}

              {/* 1. Objective */}
              <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-blue-700">
                  1. Objective
                </h2>
                <p className="mt-2.5 text-sm text-slate-700 leading-relaxed">{summary.objective}</p>
              </section>

              {/* 2. Methodology */}
              <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-blue-700">
                  2. Methodology
                </h2>
                <p className="mt-2.5 text-sm text-slate-700 leading-relaxed">{summary.methodology}</p>
              </section>

              {/* 3. Findings */}
              <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-blue-700">
                  3. Findings
                </h2>
                <ul className="mt-3 space-y-2 text-sm text-slate-700">
                  {(summary.findings || ['Not stated']).map((finding, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-blue-50 text-blue-700 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span className="leading-relaxed">{finding}</span>
                    </li>
                  ))}
                </ul>
              </section>

              {/* 4. Limitations (Explicitly separated: Author-Stated vs Inferred) */}
              <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-blue-700">
                  4. Limitations
                </h2>

                <div>
                  <h3 className="text-xs font-bold text-navy-900 uppercase tracking-wide">
                    Explicitly Stated by Authors
                  </h3>
                  {authorLimitations.length > 0 ? (
                    <ul className="mt-2 space-y-1.5 list-disc pl-5 text-sm text-slate-700">
                      {authorLimitations.map((lim, idx) => (
                        <li key={idx}>{lim.text}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1.5 text-sm text-slate-500 italic">Not stated</p>
                  )}
                </div>

                {inferredLimitations.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-violet-50/70 border border-violet-200">
                    <h3 className="text-xs font-bold text-violet-900 uppercase tracking-wide">
                      Inferred Observations (Not Explicitly Stated by Authors)
                    </h3>
                    <ul className="mt-2 space-y-1.5 list-disc pl-5 text-sm text-violet-950">
                      {inferredLimitations.map((lim, idx) => (
                        <li key={idx}>{lim.text}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>

              {/* 5. Key Takeaways */}
              <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-blue-700">
                  5. Key Takeaways
                </h2>
                <ol className="mt-3 space-y-2 text-sm text-slate-700">
                  {(summary.takeaways || ['Not stated']).map((takeaway, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-lg bg-navy-900 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span className="leading-relaxed">{takeaway}</span>
                    </li>
                  ))}
                </ol>
              </section>

              {/* Evidence & Source Quotations */}
              <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Quote className="w-4 h-4 text-violet-600" />
                    <h2 className="text-sm font-extrabold uppercase tracking-wider text-navy-900">
                      Supporting Evidence & Quotations ({summary.evidence?.length || 0})
                    </h2>
                  </div>
                </div>

                <div className="mt-4 space-y-3">
                  {(summary.evidence || []).map((ev, idx) => (
                    <div
                      key={idx}
                      className={`p-4 rounded-xl border text-sm transition ${
                        ev.verificationStatus === 'verified'
                          ? 'bg-slate-50/80 border-slate-200'
                          : ev.verificationStatus === 'partial'
                          ? 'bg-amber-50/60 border-amber-200'
                          : 'bg-rose-50/60 border-rose-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase text-slate-500">
                          {ev.section || 'Unknown Section'}
                        </span>
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                              ev.verificationStatus === 'verified'
                                ? 'bg-emerald-100 text-emerald-800'
                                : ev.verificationStatus === 'partial'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {ev.verificationStatus}
                          </span>
                          {(ev.matchedPage || ev.page) && (
                            <button
                              type="button"
                              onClick={() => handleJumpToEvidence(ev)}
                              className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800 hover:bg-blue-200 transition"
                            >
                              Jump to Page {ev.matchedPage || ev.page}
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="mt-2 font-semibold text-navy-900">{ev.claim}</p>
                      <blockquote className="mt-2 pl-3 border-l-2 border-blue-500 text-xs text-slate-600 italic">
                        “{ev.quote}”
                      </blockquote>
                      {ev.verificationNotes && (
                        <p className="mt-2 text-xs text-amber-800 font-medium">{ev.verificationNotes}</p>
                      )}
                    </div>
                  ))}
                </div>

                {/* Validation Retry History */}
                {summary.validationHistory?.length > 0 && (
                  <div className="mt-5 pt-4 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setShowAttempts((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-navy-900"
                    >
                      {showAttempts ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      Validation & Self-Correction Audit Log ({summary.validationHistory.length}{' '}
                      {summary.validationHistory.length === 1 ? 'attempt' : 'attempts'})
                    </button>

                    {showAttempts && (
                      <div className="mt-3 space-y-2">
                        {summary.validationHistory.map((att) => (
                          <div
                            key={att.attemptNumber}
                            className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between font-bold text-navy-900">
                              <span>Attempt #{att.attemptNumber}</span>
                              <span>
                                Verified: {att.verifiedCount} · Unverified: {att.unverifiedCount}
                              </span>
                            </div>
                            {att.critiqueSummary && <p className="text-slate-600">{att.critiqueSummary}</p>}
                            {att.errors?.length > 0 && (
                              <ul className="list-disc pl-4 text-rose-700">
                                {att.errors.map((e, i) => (
                                  <li key={i}>{e}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        title="Delete Research Paper?"
        message="This will permanently delete the paper record, all segmented chunks, vector embeddings, generated summary, and stored PDF file from our servers. This cannot be undone."
        confirmLabel="Delete Permanently"
        destructive
        loading={actionBusy}
        onConfirm={handleDelete}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  );
}
