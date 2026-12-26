# Research Paper Summarizer — REST API Documentation

Base URL: `http://localhost:5000/api`

All protected routes require an `Authorization: Bearer <JWT_TOKEN>` header.

## Health & System Status

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Returns database connectivity and active queue mode (`bullmq-redis` or `local-in-process`). |
| `GET` | `/api/system/status` | Bearer | Returns safe, non-secret configuration status for MongoDB, Vector Search, LLM, Embeddings, OCR, and Queue. |

## Authentication

| Method | Endpoint | Auth | Body / Notes |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | `{ "name", "email", "password" }` — Hashes password with bcrypt (12 rounds) and returns `{ token, user }`. |
| `POST` | `/api/auth/login` | Public | `{ "email", "password" }` — Verifies credentials and returns `{ token, user }`. |
| `GET` | `/api/auth/me` | Bearer | Returns the authenticated user's safe profile. |
| `PUT` | `/api/auth/profile` | Bearer | `{ "name", "email" }` — Updates user profile fields. |
| `PUT` | `/api/auth/password` | Bearer | `{ "currentPassword", "newPassword" }` — Verifies current password and updates hash. |
| `POST` | `/api/auth/logout` | Bearer | Confirms session logout. |

## Papers (PDF Upload & URL Link Import)

| Method | Endpoint | Auth | Body / Query / Notes |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/papers/upload` | Bearer | `multipart/form-data` with `file` (`.pdf`, magic-byte verified), optional `title`, `autoProcess`. |
| `POST` | `/api/papers/import-url` | Bearer | `{ "url", "title", "autoProcess" }` — Supports direct PDF URLs, arXiv `/abs/` links (auto-converted to PDF), and public HTML research webpages. Enforces SSRF protection. |
| `GET` | `/api/papers` | Bearer | Query params: `search`, `status`, `dateFrom`, `dateTo`, `page`, `limit`. Scoped strictly to `req.userId`. |
| `GET` | `/api/papers/:id` | Bearer | Returns paper metadata (add `?includePages=true` for extracted page text). |
| `GET` | `/api/papers/:id/file` | Bearer | Streams the original uploaded or URL-downloaded PDF file (`application/pdf`). |
| `GET` | `/api/papers/:id/status` | Bearer | Returns live processing stage (`Uploaded` → `Completed` / `Needs human review` / `Failed`) and `statusHistory`. |
| `POST` | `/api/papers/:id/process` | Bearer | `{ "forceRegenerate": false }` — Queues processing while preventing duplicate active jobs. |
| `DELETE` | `/api/papers/:id` | Bearer | Permanently deletes paper, chunks, vector embeddings, summary, and stored PDF file. |

## Summaries

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/summaries/:paperId` | Bearer | Returns `{ paper, summary }` including the 5 structured sections, evidence entries, warnings, and validation history. |
| `POST` | `/api/summaries/:paperId/regenerate` | Bearer | Forces fresh RAG summarization, evidence verification, and self-correction loop. |
| `GET` | `/api/summaries/:paperId/export` | Bearer | Exports summary via `?format=markdown` (default), `?format=pdf`, or `?format=json`. |

## Dashboard

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/dashboard/stats` | Bearer | Real MongoDB aggregation of total papers, completed, needs review, failed, evidence verification rate, and status breakdown. |
| `GET` | `/api/dashboard/recent` | Bearer | Returns latest 8 papers and recent status-transition activity feed. |
