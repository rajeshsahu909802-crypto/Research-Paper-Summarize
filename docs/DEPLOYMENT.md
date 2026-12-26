# Deployment & Provider Configuration Guide

## 1. MongoDB Atlas & Vector Search Setup

1. Create a MongoDB Atlas cluster (M0 free tier or higher) and obtain your `MONGODB_URI`.
2. In Atlas, navigate to **Atlas Search → Create Search Index → Atlas Vector Search (JSON Editor)**.
3. Select database `research_paper_summarizer` and collection `chunks`.
4. Name the index `chunk_embedding_index` (matching `MONGODB_VECTOR_INDEX` in `.env`).
5. Paste the contents of `docs/atlas-vector-index.json`, ensuring `numDimensions` matches your chosen `EMBEDDING_DIMENSIONS` (e.g., `1536` for OpenAI `text-embedding-3-small`, `768` for Gemini `text-embedding-004`).

## 2. Configuring AI & Embedding Providers

All provider logic lives in modular adapters (`server/src/services/ai/llmProvider.js` and `server/src/services/embeddings/embeddingProvider.js`). Switch providers by updating `.env` without modifying application code:

### Option A: OpenAI
```env
LLM_PROVIDER=openai
LLM_API_KEY=sk-...
LLM_MODEL=gpt-4o-mini
LLM_BASE_URL=https://api.openai.com/v1

EMBEDDING_PROVIDER=openai
EMBEDDING_API_KEY=sk-...
EMBEDDING_MODEL=text-embedding-3-small
EMBEDDING_DIMENSIONS=1536
EMBEDDING_BASE_URL=https://api.openai.com/v1
```

### Option B: Google Gemini
```env
LLM_PROVIDER=gemini
LLM_API_KEY=AIza...
LLM_MODEL=gemini-2.5-flash

EMBEDDING_PROVIDER=gemini
EMBEDDING_API_KEY=AIza...
EMBEDDING_MODEL=text-embedding-004
EMBEDDING_DIMENSIONS=768
```

### Option C: Anthropic (LLM) + OpenAI-Compatible Embeddings
```env
LLM_PROVIDER=anthropic
LLM_API_KEY=sk-ant-...
LLM_MODEL=claude-3-5-sonnet-latest
```

### Option D: Local / Self-Hosted OpenAI-Compatible Endpoint (Ollama, vLLM, OpenRouter)
```env
LLM_PROVIDER=openai-compatible
LLM_API_KEY=your-token
LLM_MODEL=llama-3.1-70b-instruct
LLM_BASE_URL=http://localhost:11434/v1
```

## 3. Background Processing Queue (BullMQ + Redis)

- **Production**: Provision a Redis instance (Upstash, Redis Cloud, or managed Redis) and set `REDIS_URL=redis://...`. The server automatically connects BullMQ with exponential backoff retries.
- **Local Development**: Leave `REDIS_URL` empty. The server transparently uses its non-blocking local in-process queue and reports `activeMode: "local-in-process"` in `/api/system/status`.

## 4. Scanned PDF OCR Configuration

- Default (`OCR_PROVIDER=none`): Digital PDFs work immediately; scanned/image-only PDFs are honestly detected and rejected with an actionable error instead of returning garbage text.
- Local Tesseract (`OCR_PROVIDER=tesseract`): Install `tesseract-ocr` on the host machine.
- External OCR API (`OCR_PROVIDER=external-api`): Set `OCR_API_URL` and `OCR_API_KEY`.

## 5. Production Deployment Checklist

- Deploy **Backend** (`server/`) to Render, Railway, Fly.io, or AWS ECS with persistent disk or object storage for `UPLOAD_DIR`.
- Deploy **Frontend** (`client/`, build command `npm run build`, output `dist/`) to Vercel, Netlify, or Cloudflare Pages, setting `VITE_API_BASE_URL=https://your-api-domain.com/api`.
- Set `CLIENT_URL` on the backend to your exact frontend origin.
- Use a cryptographically random 64-character `JWT_SECRET` and enforce HTTPS.
- Note on Data Retention: Deleting a paper deletes its MongoDB documents, vector chunks, and stored PDF file immediately. External database snapshots and third-party LLM API request logs are governed by your cloud and AI provider retention policies.
