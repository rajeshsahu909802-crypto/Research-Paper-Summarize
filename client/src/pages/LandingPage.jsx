import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpenCheck,
  Sparkles,
  ShieldCheck,
  FileSearch,
  FolderKanban,
  Upload,
  Cpu,
  CheckCircle2,
  ArrowRight,
  Link2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import ResearchChatbot from '../components/ResearchChatbot';

const LEGAL_MODALS = {
  contact: {
    title: 'Contact Research Paper Summarizer',
    body: 'For institutional deployments, API provider integration questions, or bug reports, contact your platform administrator or open an issue in the repository.',
  },
  privacy: {
    title: 'Privacy Policy',
    body: 'Uploaded PDFs, URL imports, text chunks, vector embeddings, and summaries are strictly scoped to your authenticated user account. Deleting a paper permanently removes its database records, embeddings, and local PDF file. Note: excerpts sent to your configured third-party LLM or embedding API provider are governed by that provider’s data retention policy.',
  },
  terms: {
    title: 'Terms of Use',
    body: 'Research Paper Summarizer is a research reading aid designed to surface verifiable, source-linked summaries. Always inspect the cited quotations and original PDF pages before citing claims in academic, clinical, or regulatory work.',
  },
};

export default function LandingPage() {
  const { user } = useAuth();
  const [activeModal, setActiveModal] = useState(null);

  return (
    <div id="home" className="min-h-screen bg-white text-slate-900 flex flex-col">
      {/* Navbar */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-navy-900 via-blue-700 to-violet-600 flex items-center justify-center text-white shadow-sm">
              <BookOpenCheck className="w-5 h-5" />
            </div>
            <span className="font-extrabold text-navy-900 tracking-tight text-base">
              Research Paper Summarizer
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#home" className="hover:text-navy-900 transition">
              Home
            </a>
            <a href="#features" className="hover:text-navy-900 transition">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-navy-900 transition">
              How It Works
            </a>
            <a href="#about" className="hover:text-navy-900 transition">
              About
            </a>
          </nav>

          <div className="flex items-center gap-3">
            {user ? (
              <Link
                to="/dashboard"
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-navy-900 text-white hover:bg-navy-800 transition"
              >
                Go to Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-navy-900 hover:bg-slate-100 transition"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700 shadow-sm transition"
                >
                  Sign Up
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-navy-900 via-navy-900 to-navy-800 text-white">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(124,58,237,0.22),transparent_45%),radial-gradient(circle_at_bottom_left,rgba(37,99,235,0.25),transparent_50%)]" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-28">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-semibold text-blue-200 mb-6">
              <ShieldCheck className="w-4 h-4 text-blue-400" />
              Evidence-Backed RAG · Verbatim Quotations · PDF & URL Support
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.1]">
              Understand Research Papers Smarter and Faster.
            </h1>

            <p className="mt-6 text-lg text-slate-300 leading-relaxed max-w-2xl">
              Upload any academic PDF or paste a paper URL (including arXiv links) to generate structured,
              evidence-backed summaries covering Objective, Methodology, Findings, Limitations, and Key Takeaways —
              with every claim verified against exact quotations, section names, and page numbers.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-4">
              <Link
                to={user ? '/upload' : '/register'}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl text-sm font-bold bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-900/30 transition"
              >
                Start Summarizing
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href="#features"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl text-sm font-semibold bg-white/10 hover:bg-white/15 text-white border border-white/20 transition"
              >
                Explore Features
              </a>
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-6 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Zero Hallucinated Stats
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> 3-Retry Self-Correction Loop
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Link2 className="w-4 h-4 text-blue-400" /> PDF Upload & Direct URL Import
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Cards */}
      <section id="features" className="py-20 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-600">Capabilities</span>
            <h2 className="mt-2 text-3xl font-extrabold text-navy-900 tracking-tight">
              Built for Rigorous Academic Analysis
            </h2>
            <p className="mt-3 text-slate-600">
              Every summary is constructed through field-specific vector retrieval, strict schema validation,
              and deterministic quotation matching.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                icon: Sparkles,
                title: 'AI Summarization',
                accent: 'bg-blue-50 text-blue-600',
                desc: 'Field-specific RAG extraction produces Objective, Methodology, Findings, Author vs. Inferred Limitations, and Key Takeaways.',
              },
              {
                icon: ShieldCheck,
                title: 'Evidence Verification',
                accent: 'bg-violet-50 text-violet-600',
                desc: 'Every claim is checked against extracted source text for verbatim quotes, exact p-values, sample sizes, and percentages.',
              },
              {
                icon: FileSearch,
                title: 'PDF & URL Analysis',
                accent: 'bg-emerald-50 text-emerald-600',
                desc: 'Page-by-page PDF parsing with section detection, scanned-PDF OCR detection, plus direct arXiv and research URL ingestion.',
              },
              {
                icon: FolderKanban,
                title: 'Research Management',
                accent: 'bg-amber-50 text-amber-600',
                desc: 'Organize your personal paper library with status filters, split-screen PDF inspection, and Markdown, JSON, or PDF exports.',
              },
            ].map(({ icon: Icon, title, accent, desc }) => (
              <div
                key={title}
                className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm hover:shadow-md transition"
              >
                <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${accent}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="mt-5 text-lg font-bold text-navy-900">{title}</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Three-Step Workflow */}
      <section id="how-it-works" className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <span className="text-xs font-bold uppercase tracking-wider text-violet-600">How It Works</span>
            <h2 className="mt-2 text-3xl font-extrabold text-navy-900 tracking-tight">
              From Dense Paper to Verified Insights in Three Steps
            </h2>
          </div>

          <div className="mt-14 grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              {
                step: '01',
                icon: Upload,
                title: 'Upload PDF or Paste Paper URL',
                desc: 'Drag and drop an academic PDF or paste a direct paper / arXiv link. The backend extracts text page-by-page with section headings preserved.',
              },
              {
                step: '02',
                icon: Cpu,
                title: 'Vector Retrieval & Self-Correcting AI',
                desc: 'Chunks are embedded into MongoDB Atlas Vector Search. Field-specific RAG extracts each section, then audits and retries unsupported claims up to 3 times.',
              },
              {
                step: '03',
                icon: CheckCircle2,
                title: 'Inspect Evidence & Export',
                desc: 'Read the 5 structured cards side-by-side with the original PDF. Click any citation to jump to its exact page, or export to PDF or Markdown.',
              },
            ].map(({ step, icon: Icon, title, desc }) => (
              <div key={step} className="relative bg-slate-50 rounded-2xl border border-slate-200 p-7">
                <div className="flex items-center justify-between">
                  <span className="text-3xl font-black text-blue-600/20">{step}</span>
                  <div className="w-10 h-10 rounded-xl bg-navy-900 text-white flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                </div>
                <h3 className="mt-5 text-lg font-bold text-navy-900">{title}</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* About Section */}
      <section id="about" className="py-16 bg-slate-50 border-t border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-2xl font-extrabold text-navy-900">
            Designed for Students, Researchers, Educators, and Analysts
          </h2>
          <p className="mt-4 text-slate-600 leading-relaxed">
            Generic AI chatbots routinely fabricate p-values, conflate sample sizes, or invent limitations.
            Research Paper Summarizer enforces strict closed-book extraction, deterministic quotation checks,
            and transparent human-review flags whenever a claim cannot be verified directly in the paper.
          </p>
          <div className="mt-8">
            <Link
              to={user ? '/dashboard' : '/register'}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold bg-navy-900 text-white hover:bg-navy-800 transition"
            >
              Create Your Free Account
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-navy-950 text-slate-400 py-10 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-white font-bold text-sm">
            <BookOpenCheck className="w-4 h-4 text-blue-400" />
            Research Paper Summarizer
          </div>

          <div className="flex flex-wrap items-center gap-6 text-sm">
            <a href="#about" className="hover:text-white transition">
              About
            </a>
            <button
              type="button"
              onClick={() => setActiveModal('contact')}
              className="hover:text-white transition"
            >
              Contact
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('privacy')}
              className="hover:text-white transition"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('terms')}
              className="hover:text-white transition"
            >
              Terms
            </button>
          </div>
        </div>
      </footer>

      <ResearchChatbot mode="public" />

      {/* Footer Info Modal */}
      {activeModal && LEGAL_MODALS[activeModal] && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-navy-900">{LEGAL_MODALS[activeModal].title}</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="mt-3 text-sm text-slate-600 leading-relaxed">{LEGAL_MODALS[activeModal].body}</p>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-navy-900 text-white hover:bg-navy-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
