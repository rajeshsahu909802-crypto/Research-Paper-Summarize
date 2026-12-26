import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UploadCloud,
  FileText,
  Link2,
  X,
  AlertCircle,
  CheckCircle2,
  Loader2,
  AlertTriangle,
  ArrowRight,
  Globe,
} from 'lucide-react';
import { papersApi } from '../services/api';
import { PROCESSING_STAGES, formatBytes, isProcessingStatus } from '../utils/formatters';
import StatusBadge from '../components/StatusBadge';

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024;

export default function UploadPaperPage() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const abortControllerRef = useRef(null);

  const [mode, setMode] = useState('pdf'); // 'pdf' | 'url'
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [customTitle, setCustomTitle] = useState('');
  const [paperUrl, setPaperUrl] = useState('');

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState('');

  const [activePaper, setActivePaper] = useState(null);

  // Poll processing status while paper is in an active processing stage
  useEffect(() => {
    if (!activePaper?._id) return undefined;
    if (!isProcessingStatus(activePaper.status)) return undefined;

    const timer = setInterval(async () => {
      try {
        const latest = await papersApi.getStatus(activePaper._id);
        setActivePaper((prev) => ({ ...prev, ...latest }));
      } catch {
        // keep polling unless unmounted
      }
    }, 2000);

    return () => clearInterval(timer);
  }, [activePaper?._id, activePaper?.status]);

  const validateAndSelectFile = (file) => {
    setError('');
    if (!file) return;
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setError('Invalid file format. Only PDF (.pdf) research papers are supported.');
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setError(`File is too large (${formatBytes(file.size)}). Maximum allowed size is 25 MB.`);
      return;
    }
    if (file.size < 100) {
      setError('Selected PDF file appears to be empty or corrupted.');
      return;
    }
    setSelectedFile(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files?.[0]) {
      validateAndSelectFile(e.dataTransfer.files[0]);
    }
  };

  const handleCancelUpload = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setUploading(false);
      setUploadProgress(0);
      setError('Upload canceled by user.');
    }
  };

  const handlePdfUpload = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      setError('Please select a PDF file to upload.');
      return;
    }

    setError('');
    setUploading(true);
    setUploadProgress(0);
    abortControllerRef.current = new AbortController();

    try {
      const result = await papersApi.upload(selectedFile, {
        title: customTitle.trim() || undefined,
        signal: abortControllerRef.current.signal,
        onUploadProgress: (evt) => {
          if (evt.total) {
            setUploadProgress(Math.round((evt.loaded * 100) / evt.total));
          }
        },
      });
      setActivePaper(result.paper);
      setSelectedFile(null);
      setCustomTitle('');
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') {
        setError('Upload was canceled.');
      } else {
        setError(err.message || 'Failed to upload PDF.');
      }
    } finally {
      setUploading(false);
      abortControllerRef.current = null;
    }
  };

  const handleUrlImport = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedUrl = paperUrl.trim();
    if (!trimmedUrl) {
      setError('Please enter a research paper URL (direct PDF, arXiv link, or public article URL).');
      return;
    }
    try {
      const parsed = new URL(trimmedUrl);
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        throw new Error('Protocol must be http or https');
      }
    } catch {
      setError('Please enter a valid URL starting with http:// or https://.');
      return;
    }

    setUploading(true);
    try {
      const result = await papersApi.importFromUrl({
        url: trimmedUrl,
        title: customTitle.trim() || undefined,
        autoProcess: true,
      });
      setActivePaper(result.paper);
      setPaperUrl('');
      setCustomTitle('');
    } catch (err) {
      setError(err.message || 'Failed to import paper from URL.');
    } finally {
      setUploading(false);
    }
  };

  const currentStageIndex = activePaper
    ? PROCESSING_STAGES.indexOf(activePaper.status)
    : -1;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-navy-900 tracking-tight">Upload or Import Research Paper</h1>
        <p className="text-sm text-slate-600 mt-1">
          Upload a PDF from your device or paste a direct paper / arXiv URL for evidence-backed AI summarization.
        </p>
      </div>

      {/* Mode Switcher */}
      <div className="inline-flex p-1 bg-slate-200/70 rounded-xl">
        <button
          type="button"
          onClick={() => {
            setMode('pdf');
            setError('');
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition ${
            mode === 'pdf' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600 hover:text-navy-900'
          }`}
        >
          <UploadCloud className="w-4 h-4" />
          Upload PDF File
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('url');
            setError('');
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition ${
            mode === 'url' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600 hover:text-navy-900'
          }`}
        >
          <Link2 className="w-4 h-4" />
          Import via URL Link
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Upload / URL Form Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        {mode === 'pdf' ? (
          <form onSubmit={handlePdfUpload} className="space-y-5">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-10 text-center cursor-pointer transition ${
                dragActive
                  ? 'border-blue-600 bg-blue-50/60'
                  : 'border-slate-300 hover:border-blue-400 hover:bg-slate-50'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => validateAndSelectFile(e.target.files?.[0])}
              />
              <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
                <UploadCloud className="w-6 h-6" />
              </div>
              <p className="mt-4 text-sm font-bold text-navy-900">
                Drag & drop your research PDF here, or click to browse
              </p>
              <p className="mt-1 text-xs text-slate-500">
                PDF files only · Maximum size 25 MB · Page numbers & sections preserved automatically
              </p>
            </div>

            {selectedFile && (
              <div className="flex items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className="w-5 h-5 text-blue-600 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-navy-900 truncate">{selectedFile.name}</p>
                    <p className="text-xs text-slate-500">{formatBytes(selectedFile.size)}</p>
                  </div>
                </div>
                {!uploading && (
                  <button
                    type="button"
                    onClick={() => setSelectedFile(null)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                    aria-label="Remove selected file"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            <div>
              <label htmlFor="pdfTitle" className="block text-sm font-semibold text-slate-700 mb-1.5">
                Custom Paper Title <span className="text-slate-400 font-normal">(optional — auto-detected from PDF)</span>
              </label>
              <input
                id="pdfTitle"
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="e.g., Attention Is All You Need"
                className="w-full px-4 py-2.5 text-sm border border-slate-300 rounded-xl focus:border-blue-600"
              />
            </div>

            {uploading && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                  <span>Uploading PDF…</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-600 transition-all duration-200"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={uploading || !selectedFile}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 transition"
              >
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UploadCloud className="w-4 h-4" />}
                {uploading ? 'Uploading…' : 'Upload & Summarize Paper'}
              </button>
              {uploading && (
                <button
                  type="button"
                  onClick={handleCancelUpload}
                  className="px-4 py-2.5 rounded-xl text-sm font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 transition"
                >
                  Cancel Upload
                </button>
              )}
            </div>
          </form>
        ) : (
          <form onSubmit={handleUrlImport} className="space-y-5">
            <div>
              <label htmlFor="paperUrl" className="block text-sm font-semibold text-slate-700 mb-1.5">
                Research Paper URL
              </label>
              <div className="relative">
                <Globe className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="paperUrl"
                  type="url"
                  required
                  value={paperUrl}
                  onChange={(e) => setPaperUrl(e.target.value)}
                  placeholder="https://arxiv.org/abs/1706.03762 or https://example.edu/paper.pdf"
                  className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-xl focus:border-blue-600"
                />
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                Supports direct PDF links, arXiv abstract/PDF URLs (auto-converted to PDF), and open-access research webpages.
              </p>
            </div>

            <div>
              <label htmlFor="urlTitle" className="block text-sm font-semibold text-slate-700 mb-1.5">
                Custom Paper Title <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <input
                id="urlTitle"
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Auto-extracted from PDF metadata or webpage"
                className="w-full px-4 py-2.5 text-sm border border-slate-300 rounded-xl focus:border-blue-600"
              />
            </div>

            <button
              type="submit"
              disabled={uploading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 transition"
            >
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
              {uploading ? 'Fetching & Importing…' : 'Import URL & Summarize'}
            </button>
          </form>
        )}
      </div>

      {/* Live 10-Stage Processing Pipeline Tracker */}
      {activePaper && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-navy-900">{activePaper.title}</h2>
              <p className="text-xs text-slate-500 mt-0.5">{activePaper.statusMessage}</p>
            </div>
            <StatusBadge status={activePaper.status} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {PROCESSING_STAGES.map((stage, idx) => {
              const isDone =
                activePaper.status === 'Completed' ||
                activePaper.status === 'Needs human review' ||
                (currentStageIndex > idx && activePaper.status !== 'Failed');
              const isCurrent = activePaper.status === stage && stage !== 'Completed';

              return (
                <div
                  key={stage}
                  className={`p-3 rounded-xl border text-xs flex items-center gap-2.5 ${
                    isDone
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800'
                      : isCurrent
                      ? 'bg-blue-50 border-blue-300 text-blue-800 font-semibold'
                      : 'bg-slate-50 border-slate-200 text-slate-500'
                  }`}
                >
                  {isDone ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : isCurrent ? (
                    <Loader2 className="w-4 h-4 text-blue-600 animate-spin shrink-0" />
                  ) : (
                    <span className="w-4 h-4 rounded-full border border-slate-300 inline-flex items-center justify-center text-[10px] shrink-0">
                      {idx + 1}
                    </span>
                  )}
                  <span className="truncate">{stage}</span>
                </div>
              );
            })}
          </div>

          {activePaper.status === 'Failed' && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">
              <p className="font-bold">Processing Failed</p>
              <p className="mt-1 text-xs">{activePaper.errorMessage || activePaper.statusMessage}</p>
            </div>
          )}

          {activePaper.status === 'Needs human review' && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              <div>
                <p className="font-bold">Needs Human Review</p>
                <p className="mt-0.5 text-xs">
                  The AI summary was generated, but one or more claims could not be verified after 3 retries. Inspect the warnings on the results page.
                </p>
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => navigate(`/papers/${activePaper._id}`)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-white bg-navy-900 hover:bg-navy-800 transition"
            >
              Open Paper & Summary
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
