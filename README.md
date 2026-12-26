# Research Paper Summarizer

A full-stack MERN (MongoDB Atlas, Express.js, React + Vite, Node.js) SaaS web application that transforms uploaded academic PDFs **and research paper URLs (including arXiv links)** into structured, evidence-backed summaries with deterministic quotation verification and a 3-retry self-correction loop.

## Key Capabilities

- **Dual Ingestion (PDF Upload + URL Link)**: Drag-and-drop PDF upload with magic-byte validation, progress tracking, and cancellation — plus direct URL import supporting PDF URLs, arXiv `/abs/` auto-conversion, and public HTML research articles with SSRF protection.
- **Page-by-Page Extraction & Scanned PDF Detection**: Preserves page numbers, detects academic section headings (`Abstract`, `Introduction`, `Methodology`, `Results`, `Discussion`, `Limitations`, `Conclusion`, `References`), and detects scanned PDFs with a configurable OCR path.
- **Field-Specific RAG with MongoDB Atlas Vector Search**: Segments papers into coherent 500–800 token sentence-aligned chunks, embeds them via a configurable provider, and retrieves field-specific context strictly scoped by `paperId` and `userId`.
- **5 Structured Summary Sections**:
  1. **Objective**
  2. **Methodology**
  3. **Findings** (preserving exact numbers, units, sample sizes, and p-values)
  4. **Limitations** (separating explicitly stated author limitations from inferred observations, or `"Not stated"`)
  5. **Key Takeaways** (3–5 grounded conclusions)
- **Deterministic Evidence Verification & Self-Correction Loop**: Verifies every verbatim quotation and quantitative token against the extracted PDF text, runs an AI critique (`SUPPORTED`, `PARTIAL`, `UNSUPPORTED`, `DISTORTED`), sends specific errors back to the model for up to 3 correction retries, and flags papers as `Needs human review` if verification still fails.
- **Split-Pane Research Reader & Exports**: Inspect the original PDF or extracted page text side-by-side with the summary, click any citation to jump directly to its page, and export summaries as Markdown, JSON, or formatted PDF.

## Project Structure

```text
research-paper-summarizer/
├── client/                  # React + Vite + Tailwind CSS + Recharts frontend
│   └── src/
│       ├── components/      # ProtectedRoute, StatusBadge, ConfirmDialog
│       ├── context/         # AuthContext (JWT session management)
│       ├── layouts/         # DashboardLayout (sidebar, top bar, notifications)
│       ├── pages/           # Landing, Login, Register, Dashboard, Upload, Library, SummaryResults, Settings
│       ├── services/        # Axios API client
│       └── utils/           # Formatters and 10-stage status helpers
├── server/                  # Node.js + Express + Mongoose REST API
│   └── src/
│       ├── config/          # Environment loader & MongoDB Atlas connection
│       ├── controllers/     # Auth, Papers, Summaries, Dashboard controllers
│       ├── jobs/            # BullMQ + Redis queue (with local async fallback) & 10-stage worker
│       ├── middleware/      # JWT auth, Multer secure PDF upload, centralized error handler
│       ├── models/          # User, Paper, Chunk, Summary Mongoose schemas
│       ├── routes/          # REST API route definitions
│       ├── services/
│       │   ├── ai/          # Configurable LLM provider adapter
│       │   ├── embeddings/  # Configurable Embedding provider adapter
│       │   ├── pdf/         # Page-by-page PDF extractor, OCR hook, sentence-aware chunker
│       │   ├── rag/         # MongoDB Atlas Vector Search retriever + cosine fallback
│       │   ├── summarization/ # Field extraction + critique + 3-retry self-correction loop
│       │   ├── url/         # SSRF-safe URL paper fetcher (PDF, arXiv, HTML)
│       │   └── validation/  # JSON schema validator, quotation matcher, numeric preservation checker
│       └── utils/           # Errors, redacted logger, validators, Markdown/PDF exporters
├── docs/
│   ├── API.md               # Complete REST API reference
│   ├── DEPLOYMENT.md        # Provider setup, Atlas Vector Search, Redis, and deployment guide
│   └── atlas-vector-index.json
├── tests/                   # Automated unit & end-to-end test suite (Node test runner)
└── .env.example
```

## Quick Start

### 1. Prerequisites
- Node.js 18+
- MongoDB Atlas cluster (see `docs/DEPLOYMENT.md` for Vector Search index setup)
- An LLM & Embedding API key (OpenAI, Gemini, Anthropic, or OpenAI-compatible)
- Optional: Redis URL for BullMQ distributed background jobs

### 2. Configure Environment Variables
```bash
cp .env.example server/.env
# Edit server/.env and fill in MONGODB_URI, JWT_SECRET, LLM_API_KEY, and EMBEDDING_API_KEY
```

### 3. Install Dependencies
```bash
npm run install:all
```

### 4. Run Locally (Development)
In terminal 1 (Backend API on port 5000):
```bash
npm run dev:server
```
In terminal 2 (Frontend Vite app on port 5173):
```bash
npm run dev:client
```

### 5. Run Automated Tests
```bash
npm test
```

See `docs/API.md` for full endpoint documentation and `docs/DEPLOYMENT.md` for production deployment and provider switching instructions.
