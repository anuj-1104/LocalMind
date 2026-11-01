# LocalMind AI — Backend API Documentation (Frontend Developer Guide)

> **Base URL (local dev):** `http://127.0.0.1:8000`
> **Interactive Swagger UI:** `http://127.0.0.1:8000/docs` (auto-generated OpenAPI)
> **Alternative docs:** `http://127.0.0.1:8000/redoc`
>
> **Stack:** FastAPI + MongoDB + Ollama (Qwen 2.5:3b) + FAISS vector store. All runtime inference, storage, and retrieval are local; no cloud API is used.
> All unprotected static UI lives at `/studio/`.

---

## Table of Contents

1. [General Conventions](#1-general-conventions)
2. [Authentication & Token Flow (MUST READ)](#2-authentication--token-flow-must-read)
3. [Standard Error Format & HTTP Status Codes](#3-standard-error-format--http-status-codes)
4. [Streaming Responses (SSE) — How to consume](#4-streaming-responses-sse--how-to-consume)
5. [Auth Endpoints](#5-auth-endpoints)
6. [Health Endpoints](#6-health-endpoints)
7. [Chat Endpoints](#7-chat-endpoints)
8. [Document Endpoints](#8-document-endpoints)
9. [Workspace Endpoints](#9-workspace-endpoints)
10. [Memory Endpoints](#10-memory-endpoints)
11. [User Knowledge / Interest Graph](#11-user-knowledge--interest-graph)
12. [Automation Endpoints](#12-automation-endpoints)
13. [Mobile & Offline Endpoints](#13-mobile--offline-endpoints)
14. [Legacy Streaming Endpoints (Deprecated)](#14-legacy-streaming-endpoints-deprecated)
15. [Data Model Reference (serialized shapes)](#15-data-model-reference-serialized-shapes)
16. [Frontend Integration Patterns (code examples)](#16-frontend-integration-patterns-code-examples)
17. [Object Models Checklist](#17-object-models-checklist)

---

## 1. General Conventions

### 1.1 Response Envelope
**Every** JSON endpoint returns the same 3-key wrapper:

```json
{
  "success": true,
  "message": "Human readable status message",
  "data": { }        // can be object, array, string, or null
}
```

### 1.2 Content-Type
- JSON endpoints: send `Content-Type: application/json`.
- File upload: send `multipart/form-data`.
- Streaming: response `Content-Type: text/event-stream`.

### 1.3 Authentication Header
All protected endpoints require:

```
Authorization: Bearer <access_token>
```

### 1.4 IDs
All IDs (`user_id`, `document_id`, `workspace_id`, `session_id`, `memory_id`, `node_id`) are **24-char MongoDB ObjectId hex strings** (`64c2...`) once serialized. Pass them as strings in URL paths and JSON bodies.

### 1.5 Dates / Times
All timestamps are **UTC ISO-8601 strings** (`2026-09-07T12:00:00.000Z`). Format on the client with a UTC-aware JS Date.

---

## 2. Authentication & Token Flow (MUST READ)

1. **Register** → `POST /api/auth/register` → get `access_token` + `refresh_token`.
2. **Login** → `POST /api/auth/login` → get `access_token` + `refresh_token`.
3. Send `Authorization: Bearer <access_token>` on every protected call.
4. When you get `401` → call `POST /api/auth/refresh` with the `refresh_token` → get fresh pair.
5. On logout, the client discards tokens (server is stateless for logout).

**Token lifetimes (server defaults):**
- `access_token`: 10080 minutes (7 days)
- `refresh_token`: 30 days

**Frontend implementation notes:**
- Store tokens in `localStorage`/`SecureHttpOnly cookie`/OS keychain of the app.
- Build an **API client wrapper / interceptor** that:
  - attaches the Bearer header automatically,
  - on response `401` automatically calls `/refresh` once and **retries the original request**,
  - if refresh also fails → force logout to login screen.

---

## 3. Standard Error Format & HTTP Status Codes

> ⚠️ **BACKEND QUIRK — IMPORTANT:** Errors raised with `HTTPException` (4xx/5xx) are returned with **`"success": true`** by the global handler! **Always rely on the HTTP status code** for control flow, not the `success` boolean.

| Scenario | HTTP Status | Body shape |
|---|---|---|
| Validation error (missing/wrong body field) | `422` | `{"success": false, "message": "Validation error", "data": [ ...FieldError objects... ]}` |
| `HTTPException` (400/401/404/409/503...) | matching status | `{"success": true, "message": "<detail text>", "data": null}` |
| Unhandled server exception | `500` | `{"success": false, "message": "Internal server error", "data": null}` |

**Common status codes used:**
- `200` OK → normal success
- `400` Bad request → invalid ID, empty field, invalid command, unsupported file type
- `401` Unauthorized → missing/expired/invalid token
- `404` Not found → resource does not exist (or belongs to another user)
- `409` Conflict → email already registered / resource still processing
- `422` Unprocessable Entity → request body failed Pydantic validation
- `500` Internal server error → server bug
- `503` Service unavailable → database down / Ollama not running

---

## 4. Streaming Responses (SSE) — How to consume

Streaming endpoints trigger token-by-token responses when you pass `"stream": true`:
- `POST /api/chat` (and `/api/chat/message`)
- `POST /api/documents/{document_id}/ask`
- `POST /api/workspaces/{workspace_id}/ask`
- `POST /api/workspaces/{workspace_id}/summarize`

### 4.1 SSE Frame format
Each frame:

```
event: delta
data: {"text": "Hello..."}

event: sources
data: {"sources": [ {"document_id": "...", "original_filename": "file.pdf"} ]}

event: done
data: {"session_id": "..."}      // chat only

event: metadata
data: {"confidence": "document-grounded" | "model-generated", "confidence_note": "..."}

event: error
data: {"detail": "error message"}
```

### 4.2 Event catalogue

| Event | Payload `data` | Meaning |
|---|---|---|
| `delta` | `{"text": "partial token text"}` | Append this chunk to the message being rendered |
| `sources` | `{"sources": [{document_id, original_filename}]}` | List of source documents used (RAG) |
| `metadata` | `{"confidence", "confidence_note"}` | Honest indication of whether the answer was locally document-grounded or only model-generated |
| `done` | `{"session_id": "..."}` or `{}` | Stream finished — stop the typewriter |
| `error` | `{"detail": "..."}` | Stream aborted — show the detail |

### 4.3 Browser limitation
Native `EventSource` cannot send an `Authorization` header. You must use `fetch()` + manual parsing (see [section 16](#16-frontend-integration-patterns-code-examples) for a copy-paste helper).
---

## 5. Auth Endpoints

Prefix: `/api/auth`

### 5.1 Register — `POST /api/auth/register`
No auth required.

**Request body (JSON):**
```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "secret123"
}
```
| Field | Type | Rules |
|---|---|---|
| `name` | string | required, 1–100 chars |
| `email` | string (email) | required, valid email |
| `password` | string | required, 6–128 chars |

**Response 200:**
```json
{
  "success": true,
  "message": "Registration successful",
  "data": {
    "access_token": "<JWT>",
    "refresh_token": "<JWT>",
    "token_type": "bearer",
    "user": { "id": "64c...", "name": "John Doe", "email": "john@example.com", "created_at": "2026-..." }
  }
}
```
**Errors:** `409` email already registered • `422` validation.

### 5.2 Login — `POST /api/auth/login`
No auth required.

**Request body (JSON):**
```json
{ "email": "john@example.com", "password": "secret123" }
```

**Response 200:**
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "access_token": "<JWT>",
    "refresh_token": "<JWT>",
    "token_type": "bearer",
    "user": { "id": "64c...", "name": "John Doe", "email": "john@example.com", "created_at": "..." }
  }
}
```
**Errors:** `401` invalid email or password.

### 5.3 Refresh — `POST /api/auth/refresh`
No auth required.

**Request body (JSON):**
```json
{ "refresh_token": "<JWT refresh token>" }
```

**Response 200:**
```json
{
  "success": true,
  "message": "Token refreshed successfully",
  "data": { "access_token": "<new JWT>", "refresh_token": "<new JWT>", "token_type": "bearer" }
}
```
**Errors:** `401` invalid/expired refresh token or user not found.

### 5.4 Logout — `POST /api/auth/logout`
No body needed. Server-side is stateless — just discard tokens client-side.

**Response 200:**
```json
{ "success": true, "message": "Logged out successfully", "data": null }
```

### 5.5 Get Me — `GET /api/auth/me`
**Auth required.**

**Response 200:**
```json
{
  "success": true,
  "message": "Success",
  "data": { "id": "64c...", "name": "John Doe", "email": "john@example.com", "created_at": "..." }
}
```

---

## 6. Health Endpoints

Prefix: `/api/health` — **no auth required.**

### 6.1 `GET /api/health`
```json
{
  "success": true,
  "message": "Success",
  "data": {
    "status": "healthy" | "degraded",
    "mongodb": "connected" | "disconnected",
    "ollama": "running" | "not running"
  }
}
```

### 6.2 `GET /api/health/ollama`
```json
{
  "success": true,
  "message": "Success",
  "data": {
    "running": true,
    "model": "qwen2.5:3b",
    "model_fast": "qwen2.5:3b",
    "model_deep": "qwen2.5:3b",
    "model_available": true,
    "deep_model_available": true
  }
}
```

### 6.3 `GET /api/health/mongodb`
```json
{ "success": true, "message": "Success", "data": { "connected": true } }
```

**Frontend tip:** poll `/api/health` on the splash screen to show an "offline/degraded" banner before the user logs in.

---

## 7. Chat Endpoints

Prefix: `/api/chat` — **all auth required.**

### 7.1 Send Message — `POST /api/chat` (alias: `POST /api/chat/message`)
Unified chat endpoint. Supports **JSON** or **SSE streaming** (`stream: true`).

**Request body (JSON):**
```json
{
  "message": "Explain RAG in simple terms",
  "session_id": "64c...",          // optional — omit to create a new session
  "workspace_id": "64c...",        // optional — enables RAG over that workspace's docs
  "stream": false                  // optional — set true for SSE
}
```

Behavior:
- If `session_id` omitted → creates a new chat session and returns its `session_id`.
- If `workspace_id` provided → answer is RAG-grounded strictly on that workspace's documents.
- If the message asks "which documents / list documents..." inside a workspace → returns the document list reply instead.
- Hindi/Devanagari messages automatically get a Hindi-friendly system prompt.
- After every exchange the backend updates the user's interest graph (`/api/user/interest-graph`).

**JSON response 200:**
```json
{
  "success": true,
  "message": "Success",
  "data": {
    "session_id": "64c...",
    "response": "RAG (Retrieval-Augmented Generation)...",
    "uses_rag": true,
    "sources": [ { "document_id": "64c...", "original_filename": "paper.pdf" } ],
    "confidence": "document-grounded" | "model-generated",
    "confidence_note": "..."
  }
}
```
**SSE response** (`stream: true`): events `delta` → `metadata` → (`sources` if RAG) → `done` (carries `session_id`).

**Errors:** `400` invalid `workspace_id` • `404` workspace not found • `503` Ollama unavailable.
> Note: `session_id` never 400s — a non-ObjectId value is treated as a client-generated `client_id` and a new session is created/linked automatically.

### 7.2 List Sessions — `GET /api/chat/sessions`
**Auth required.** Returns newest-first array of session objects. Note `workspace_id` may be `null` (plain chat) or a string id, and `client_id` may be present when the client passed a non-ObjectId `session_id` at creation time.
```json
{
  "success": true,
  "message": "Success",
  "data": [
    { "id": "64c...", "user_id": "64c...", "title": "First message preview...", "workspace_id": null, "created_at": "...", "updated_at": "..." }
  ]
}
```

> Sessions are sorted newest-first. Each session may also contain a `client_id` field when it was created from a non-ObjectId `session_id`.

### 7.3 Get Session Messages — `GET /api/chat/sessions/{session_id}/messages`
**Response 200:**
```json
{
  "success": true,
  "message": "Success",
  "data": [
    { "id": "...", "session_id": "...", "user_id": "...", "role": "user" | "assistant", "content": "...", "created_at": "..." }
  ]
}
```
Sorted oldest first. **Errors:** `400` invalid id • `404` session not found.

### 7.4 Delete Session — `DELETE /api/chat/sessions/{session_id}`
Deletes session + all its messages.
**Response 200:**
```json
{ "success": true, "message": "Chat session deleted", "data": null }
```
**Errors:** `400` invalid id • `404` not found.
---

## 8. Document Endpoints

Prefix: `/api/documents` — **all auth required** (except noted alternatives below).

> **Upload → Process → Ready lifecycle**
> 1. `POST /api/documents/upload` (or `/text`) returns the document with `"status": "processing"`.
> 2. The backend chunks and indexes it **in the background**.
> 3. Poll `GET /api/documents/{id}/status` until `"status": "ready"` before asking questions.

### 8.1 Upload File — `POST /api/documents/upload`
**Content-Type:** `multipart/form-data`

| Form field | Type | Notes |
|---|---|---|
| `file` | file | required; only `.pdf`, `.docx`, `.txt`; max 50 MB |
| `workspace_id` | string | optional — auto-attach document to this workspace |

**cURL example:**
```bash
curl -X POST http://127.0.0.1:8000/api/documents/upload \
  -H "Authorization: Bearer <token>" \
  -F "file=@mydoc.pdf" \
  -F "workspace_id=64c..."
```

**Response 200 (processing started):**
```json
{
  "success": true,
  "message": "Document uploaded and processing in background",
  "data": { "id": "64c...", "original_filename": "mydoc.pdf", "file_type": "pdf", "status": "processing", "total_chunks": 0, "workspace_id": "64c...", "uploaded_at": "..." }
}
```
**Errors:** `400` unsupported extension / no filename • `404` workspace not found.

### 8.2 Upload Text (Mobile OCR) — `POST /api/documents/text`
Same lifecycle as upload, but content is sent as raw text. `.txt` is enforced (appended if missing).

**Request body (JSON):**
```json
{
  "filename": "Scanned_Receipt.txt",
  "content": "raw OCR text extracted by the phone...",
  "workspace_id": "64c..."        // optional
}
```

**Response 200:**
```json
{
  "success": true,
  "message": "Text document saved and processing in background",
  "data": { "id": "64c...", "original_filename": "Scanned_Receipt.txt", "file_type": "txt", "status": "processing", ... }
}
```
**Errors:** `400` empty filename/content • `404` workspace not found.

### 8.3 List Documents — `GET /api/documents`
**Response 200:**
```json
{
  "success": true,
  "message": "Success",
  "data": [ { "id": "...", "document_id": "...", "original_filename": "a.pdf", "file_type": "pdf", "status": "ready", "total_chunks": 14, "workspace_id": null, "uploaded_at": "..." } ]
}
```

### 8.4 Get Document — `GET /api/documents/{document_id}`
**Errors:** `400` invalid id • `404` not found.

### 8.5 Get Document Status — `GET /api/documents/{document_id}/status`
Poll this while `processing` to detect completion/failure.

**Response 200:**
```json
{
  "success": true,
  "message": "Success",
  "data": {
    "document_id": "64c...",
    "status": "ready" | "processing" | "failed",
    "status_message": "Document ready for AI analysis" | "Processing document...",
    "progress": 100 | 60 | 0,
    "total_chunks": 14
  }
}
```

### 8.6 Get Document Chunks — `GET /api/documents/{document_id}/chunks`
Returns the raw indexed text chunks array:
```json
{
  "success": true,
  "message": "Success",
  "data": [
    { "chunk_id": "64c...:0", "document_id": "64c...", "original_filename": "a.pdf", "chunk_index": 0, "page_number": 1, "text": "..." }
  ]
}
```
Returns `[]` if no index yet.

### 8.7 View File — `GET /api/documents/{document_id}/file` (alias: `/view`)
Streams the **original file** for in-app viewing (inline). DOCX is rendered as HTML; PDF/TXT sent with inline disposition.
**Auth:** Bearer header **OR** `?token=<JWT>` query param (for WebViews/PDF viewers).
**Errors:** `401` missing token • `400` invalid id • `404` not found.

### 8.8 Download File — `GET /api/documents/{document_id}/download`
Same auth options as view; downloads with `attachment` disposition.

### 8.9 Delete Document — `DELETE /api/documents/{document_id}`
Deletes vector index, file from disk, db record; refreshes parent workspace index.
**Response 200:**
```json
{ "success": true, "message": "Document deleted successfully", "data": null }
```
**Errors:** `400` • `404` • `500` delete failure.

### 8.10 Ask / Summarize a Document — `POST /api/documents/{document_id}/ask`
Unified Q&A + summary. **RAG-grounded only on that document.** Works JSON or SSE.

**Request body (JSON):**
```json
{
  "question": "What is the main conclusion?",
  "summarize": false,     // optional — force summary mode
  "stream": false         // optional — true for SSE
}
```
> Auto-summary triggers if the question contains `summarize/summary/overview/tldr` etc.

**JSON response 200 (Q&A):**
```json
{
  "success": true,
  "message": "Success",
  "data": {
    "answer": "The main conclusion is ...",
    "sources": [ { "chunk_id": "...", "document_id": "...", "original_filename": "a.pdf", "text": "..." } ],
    "summarized": false
  }
}
```
**JSON response 200 (summary):**
```json
{
  "success": true,
  "message": "Success",
  "data": { "answer": "This document covers ...", "sources": [ { "document_id": "...", "original_filename": "a.pdf" } ], "summarized": true }
}
```
**"No answer" response:** returns 200 with a canned answer and `"sources": []` (handle gracefully).

**SSE:** `delta` → `sources` → `done` / `error`.

**Errors:** `400` invalid id/empty question • `404` doc not found / index missing • `409` still processing • `503` Ollama down.
---

## 9. Workspace Endpoints

Prefix: `/api/workspaces` — **all auth required.**

A workspace = notebook-style room grouping documents so one question searches across all of them.

### 9.1 Create Workspace — `POST /api/workspaces`
**Request body (JSON):**
```json
{ "name": "Machine Learning", "description": "All my ML papers" }
```
`name` required (1–200 chars), `description` optional.

**Response 200:**
```json
{
  "success": true,
  "message": "Workspace created",
  "data": { "id": "64c...", "name": "Machine Learning", "description": "All my ML papers", "document_ids": [], "status": "ready", "total_chunks": 0, "created_at": "...", "updated_at": "..." }
}
```

### 9.2 List Workspaces — `GET /api/workspaces`
**Response 200:** `data` = array of workspace objects (newest first).

### 9.3 Get Workspace — `GET /api/workspaces/{workspace_id}`
**Errors:** `400` • `404`.

### 9.4 Update Workspace — `PUT /api/workspaces/{workspace_id}`
**Request body (JSON):**
```json
{ "name": "Deep Learning", "description": "Updated notes" }
```
Both optional. **Response 200:** updated workspace object.

### 9.5 Delete Workspace — `DELETE /api/workspaces/{workspace_id}`
Detaches documents (they stay in library), deletes workspace + its FAISS index.
**Response 200:** `{ "success": true, "message": "Workspace deleted", "data": null }`

### 9.6 Attach Document — `POST /api/workspaces/{workspace_id}/documents/{document_id}`
Document must be `ready`. The combined workspace index is rebuilt automatically.
**Response 200:** `{ "success": true, "message": "Document added to workspace", "data": null }`
**Errors:** `400` invalid id • `404` • `409` still processing.

### 9.7 Detach Document — `DELETE /api/workspaces/{workspace_id}/documents/{document_id}`
**Response 200:** `{ "success": true, "message": "Document removed from workspace", "data": null }`

### 9.8 List Workspace Documents — `GET /api/workspaces/{workspace_id}/documents`
**Response 200:** `data` = array of full document objects belonging to workspace.

### 9.9 Offline Index — `GET /api/workspaces/{workspace_id}/offline-index`
Lightweight index for **mobile offline storage** (id + filename + first 500-char snippet).

**Response 200:**
```json
{
  "success": true,
  "message": "Offline index generated",
  "data": [ { "document_id": "64c...", "filename": "paper.pdf", "snippet": "first chunk text..." } ]
}
```

### 9.10 Ask Workspace — `POST /api/workspaces/{workspace_id}/ask`
Unified ask + summarize **across all workspace documents**. JSON or SSE.

**Request body (JSON):**
```json
{
  "question": "Compare the methods used in these papers",
  "document_ids": ["64c...", "64c..."],  // optional — filter search to subset
  "summarize": false,                    // optional
  "stream": false                        // optional
}
```

**JSON response 200 (Q&A):**
```json
{
  "success": true,
  "message": "Success",
  "data": { "answer": "...", "sources": [ { "document_id": "...", "original_filename": "..." } ], "summarized": false }
}
```
**Summary variant:** `"summarized": true` and also contains `"summary"` key.
**"Which documents?" question:** returns a markdown list answer + `sources` = doc list.
**Errors:** `400` • `404` no index/docs • `409` workspace processing • `503`.

### 9.11 Summarize Workspace — `POST /api/workspaces/{workspace_id}/summarize`
**Request body (JSON) — may be empty `{}` too:**
```json
{ "document_ids": ["64c..."], "stream": false }
```
**Response 200:**
```json
{
  "success": true,
  "message": "Success",
  "data": { "answer": "combined summary...", "sources": [ ... ], "summarized": true }
}
```
**SSE** with `stream: true`: `delta` → `sources` → `done`.

### 9.12 Generate Mindmap — `POST /api/workspaces/{workspace_id}/mindmap`
AI-generated hierarchical **Mermaid.js** mind-map of workspace content.

**Response 200:**
```json
{
  "success": true,
  "message": "Mind-map generated successfully",
  "data": {
    "workspace_id": "64c...",
    "workspace_name": "Machine Learning",
    "mermaid": "graph TD\n  Root[\"📚 Machine Learning\"] --> ...",
    "mindmap": "graph TD ...",          // alias of mermaid
    "raw_analysis": "full LLM text...",
    "sources": [ { "document_id": "...", "original_filename": "..." } ]
  }
}
```
Render the `mermaid` string with a Mermaid.js renderer (mermaid-react / mermaid.live iframe).
**Empty workspace:** still 200 with placeholder graph + `"No documents attached yet..."` message.
---

## 10. Memory Endpoints

Prefix: `/api/memories` — **all auth required.**

> **Mobile alias:** The exact same CRUD is exposed under `/api/memory` (e.g. `POST /api/memory`, `GET /api/memory`, `GET /api/memory/search`, `/api/memory/{id}`). Use whichever is more convenient.

Memories store user notes / key-value facts. You can create with `title`/`content` OR `key`/`value` (all optional combos allowed).

### 10.1 Create Memory — `POST /api/memories`
**Request body (JSON):**
```json
{ "title": "My Notes", "content": "Some text", "category": "personal" }
```
or key/value style:
```json
{ "key": "home_lat", "value": "28.61", "category": "location" }
```
`category` defaults to `"general"` (max 50 chars).

**Response 200:** serialized memory (see [section 15.5](#155-memory)).

### 10.2 List Memories — `GET /api/memories`
Sorted newest first. `data` = array of serialized memories **with memory_id/title/key/content/value mapping** (see 15.5).

### 10.3 Get Memory — `GET /api/memories/{memory_id}`
Returns plain serialized document (has `title`, `content`, `category`). **Errors:** `400` • `404`.

### 10.4 Update Memory — `PUT /api/memories/{memory_id}`
**Request body (JSON):**
```json
{ "title": "New title", "content": "New content", "category": "work" }
```
All optional. Only provided fields update.

### 10.5 Delete Memory — `DELETE /api/memories/{memory_id}`
```json
{ "success": true, "message": "Memory deleted", "data": null }
```

### 10.6 Search Memories
- `GET /api/memories/search?q=some text`
- `POST /api/memories/search` body: `{ "query": "some text" }`

Case-insensitive regex over `title`, `content`, `category`.
**Response 200:** `data` = matching memory docs array.

---

## 11. User Knowledge / Interest Graph

Prefix: `/api/user` — **all auth required.**

The backend builds a **live knowledge graph** of the user's interests from every chat message. A taxonomy categorizes topics and co-occurrences create edges. Cold-start = fewer than 2 interests.

### 11.1 Get Interest Graph — `GET /api/user/interest-graph`
**Aliases:** `GET /api/user/user-graph`, `GET /api/user/graph`, and top-level `GET /api/user-graph` (all identical).

**Response 200:**
```json
{
  "success": true,
  "message": "Success",
  "data": {
    "is_cold_start": true,
    "total_nodes": 8,
    "total_edges": 5,
    "category_distribution": { "AI & Machine Learning": 3, "Backend & APIs": 2 },
    "nodes": [
      { "id": "64c...", "label": "RAG", "category": "AI & Machine Learning", "weight": 4, "last_referenced": "2026-..." }
    ],
    "edges": [
      { "id": "64c...", "source": "RAG", "target": "Ollama", "relation": "co_occurs_with", "weight": 2 }
    ],
    "mermaid": "graph TD\n    RAG[\"RAG (w:4)\"]\n    ..."
  }
}
```

### 11.2 Get Interests List — `GET /api/user/interests`
**Response 200:**
```json
{
  "success": true,
  "message": "Success",
  "data": { "is_cold_start": false, "interests": [ /* same node objects as above */ ] }
}
```

### 11.3 Add / Boost Interest — `POST /api/user/interests`
**Request body (JSON):**
```json
{ "topic": "Quantum Computing", "category": "Science & Medicine", "weight": 1 }
```
`topic` required; `category` defaults `"General"`; `weight` defaults `1`.
**Response 200:**
```json
{ "success": true, "message": "Interest 'Quantum Computing' added to graph", "data": null }
```
**Errors:** `400` empty topic.

### 11.4 Delete Interest Node — `DELETE /api/user/interest-graph/nodes/{node_id}`
Removes the node + all connected edges.
**Response 200:**
```json
{ "success": true, "message": "Interest node removed successfully", "data": null }
```
**Errors:** `400` invalid id • `404` node not found.

### 11.5 Reset Graph — `POST /api/user/interest-graph/reset`
Wipes all user interests & edges back to cold start.
**Response 200:**
```json
{ "success": true, "message": "Interest graph reset to Cold Start", "data": null }
```
---

## 12. Automation Endpoints

Prefix: `/api/automation` — **all auth required.**

### 12.1 Execute Command — `POST /api/automation/execute`
**Request body (JSON):**
```json
{ "command": "open_calculator" }
```
**Allowed commands:** `open_calculator`, `open_notepad`, `open_file_explorer`.

**Response 200:**
```json
{ "success": true, "message": "Command executed", "data": { } }
```
**Errors:** `400` command not allowed (detail lists allowed commands) • `500` execution failure.

### 12.2 History — `GET /api/automation/history`
Last 50 command logs.
**Response 200:**
```json
{
  "success": true,
  "message": "Success",
  "data": [ { "id": "...", "user_id": "...", "command": "open_calculator", "success": true, "error": null, "created_at": "..." } ]
}
```

---

## 13. Mobile & Offline Endpoints

Prefix: `/api/mobile` — **all auth required.**

### 13.1 Sync Voice Note — `POST /api/mobile/notes/sync`
**Request body (JSON):**
```json
{ "transcription": "remind me to buy milk tomorrow at 9" }
```
**Response 200:** AI-summarized note:
```json
{
  "success": true,
  "message": "Voice note synced successfully",
  "data": { "id": "...", "user_id": "...", "raw_text": "...", "ai_summary": "### Context...\n- [ ] Do...", "created_at": "..." }
}
```
**Errors:** `400` empty transcription • `503` Ollama down.

### 13.2 Sync Notifications — `POST /api/mobile/notifications/sync`
**Request body (JSON):**
```json
{
  "notifications": [
    { "app": "WhatsApp", "title": "Mom", "text": "Call me", "timestamp": 1725900000 },
    { "app": "GMAIL", "title": "Promo", "text": "Sale!", "timestamp": 1725900000 }
  ]
}
```
**Response 200:**
```json
{
  "success": true,
  "message": "Notifications summarized",
  "data": { "summary": "### Critical\n- Mom: Call me...\n### Daily Executive Summary\n- ..." }
}
```
**Errors:** `400` empty list • `503`.

### 13.3 Extract Geofence — `POST /api/mobile/geofence/extract`
LLM extracts `{task, location}` from natural language for a geofenced reminder.

**Request body (JSON):**
```json
{ "prompt": "when I reach the grocery store remind me to buy milk" }
```
**Response 200:**
```json
{
  "success": true,
  "message": "Geofence extracted",
  "data": { "task": "buy milk", "location": "grocery store" }
}
```
`location` can be `null` if none found.
**Errors:** `400` empty prompt / JSON parse failure • `503`.

---

## 14. Legacy Streaming Endpoints (Deprecated)

Prefix: `/api/stream` — marked deprecated and just forwards to the unified endpoints. **Only use if an old mobile app binary still points here.**

| Endpoint | Request body | Equivalent new endpoint |
|---|---|---|
| `POST /api/stream/chat` | `{message, session_id?, workspace_id?, stream?}` | `POST /api/chat` with `stream:true` |
| `POST /api/stream/documents/{document_id}` | `{question, document_ids?, summarize?}` | `POST /api/documents/{id}/ask` with `stream:true` |
| `POST /api/stream/workspaces/{workspace_id}` | `{question, document_ids?, summarize?}` | `POST /api/workspaces/{id}/ask` with `stream:true` |
| `POST /api/stream/summarize` | `{document_ids: []}` | `POST /api/workspaces/{id}/summarize` with `stream:true` |

All respond with SSE streams.
---

## 15. Data Model Reference (serialized shapes)

### 15.1 User
```json
{ "id": "64c...", "name": "...", "email": "...", "created_at": "..." }
```
(`password_hash` is never returned.)

### 15.2 Document
```json
{
  "id": "64c...", "_id": "64c...", "document_id": "64c...",
  "user_id": "64c...",
  "original_filename": "file.pdf",
  "stored_filename": "generated-name.pdf",
  "file_type": "pdf",
  "file_path": "C:/.../uploads/documents/...",
  "total_chunks": 14,
  "workspace_id": null,
  "status": "processing",
  "uploaded_at": "2026-09-07T10:00:00"
}
```
`status` ∈ `processing` | `ready` | `failed`.

### 15.3 Chat Session
```json
{ "id": "64c...", "user_id": "64c...", "title": "...", "workspace_id": null, "created_at": "...", "updated_at": "..." }
```

### 15.4 Chat Message
```json
{ "id": "64c...", "session_id": "64c...", "user_id": "64c...", "role": "user", "content": "...", "created_at": "..." }
```

### 15.5 Memory
`list` endpoint adds alias fields (`memory_id`, plus `key`=title, `value`=content):
```json
{
  "id": "64c...", "memory_id": "64c...", "user_id": "64c...",
  "title": "...", "key": "...",
  "content": "...", "value": "...",
  "category": "general",
  "created_at": "...", "updated_at": "..."
}
```

### 15.6 Workspace
```json
{
  "id": "64c...", "user_id": "64c...", "name": "...", "description": "...",
  "document_ids": ["64c..."],
  "status": "ready",
  "total_chunks": 20,
  "created_at": "...", "updated_at": "..."
}
```

### 15.7 User Interest Graph
```json
{
  "is_cold_start": true,
  "total_nodes": 0, "total_edges": 0,
  "category_distribution": {},
  "nodes": [ { "id": "...", "label": "...", "category": "...", "weight": 1, "last_referenced": "..." } ],
  "edges": [ { "id": "...", "source": "...", "target": "...", "relation": "co_occurs_with", "weight": 1 } ],
  "mermaid": "graph TD..."
}
```
Categories come from a built-in taxonomy: `AI & Machine Learning`, `Backend & APIs`, `Databases & Storage`, `Cloud & DevOps`, `Frontend & Mobile`, `Data & Analytics`, `Security & Cryptography`, `Science & Medicine`, `Business & Finance`, `General`.
---

## 16. Frontend Integration Patterns (code examples)

### 16.1 API client core (fetch wrapper with auto-refresh)

```js
// apiClient.js
const BASE_URL = "http://127.0.0.1:8000";

let tokens = JSON.parse(localStorage.getItem("lm_tokens") || "null");
const saveTokens = (t) => { tokens = t; localStorage.setItem("lm_tokens", JSON.stringify(t)); };

async function request(method, path, { body, isForm = false } = {}) {
  const headers = {};
  if (tokens?.access_token) headers["Authorization"] = `Bearer ${tokens.access_token}`;
  let payload;
  if (isForm) { payload = body; }                    // FormData — let fetch set boundary
  else if (body !== undefined) { headers["Content-Type"] = "application/json"; payload = JSON.stringify(body); }

  let res = await fetch(`${BASE_URL}${path}`, { method, headers, body: payload });

  // Automatic token refresh on 401 (once)
  if (res.status === 401 && tokens?.refresh_token) {
    const r = await fetch(`${BASE_URL}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: tokens.refresh_token }),
    });
    if (r.ok) {
      saveTokens((await r.json()).data);
      return request(method, path, { body, isForm }); // retry original request
    }
    localStorage.removeItem("lm_tokens");            // refresh failed -> logout
    window.location.href = "/login";
  }
  const json = await res.json();
  if (!res.ok) throw new ApiError(res.status, json.message, json.data);
  return json.data;                                   // always return `data`
}
export const api = {
  get:  (p) => request("GET", p),
  post: (p, b) => request("POST", p, { body: b }),
  put:  (p, b) => request("PUT", p, { body: b }),
  del:  (p) => request("DELETE", p),
  upload: (p, fd) => request("POST", p, { body: fd, isForm: true }),
};
```

### 16.2 File upload + progress polling

```js
async function uploadAndWait(file, workspaceId) {
  const fd = new FormData();
  fd.append("file", file);
  if (workspaceId) fd.append("workspace_id", workspaceId);

  const doc = await api.upload("/api/documents/upload", fd);  // status: "processing"
  const id = doc.document_id || doc.id;

  // Poll until ready / failed
  while (true) {
    const status = await api.get(`/api/documents/${id}/status`);
    if (status.status === "ready")  { showProgress(100); return id; }
    if (status.status === "failed") { throw new Error("Document processing failed"); }
    showProgress(status.progress);
    await sleep(1500);                                        // 1.5s between polls
  }
}
```

### 16.3 Chat with SSE streaming (typewriter effect)

```js
async function streamChat(payload) {
  const res = await fetch(`${BASE_URL}/api/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${tokens.access_token}`,
    },
    body: JSON.stringify({ ...payload, stream: true }),
  });

  if (!res.body) return;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();

  let buffer = "";
  const onEvent = {
    delta:  (d) => appendText(d.text),
    sources:(d) => renderSources(d.sources),
    done:   (d) => finalize(d.session_id),
    error:  (d) => showError(d.detail),
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    // Split on blank-line frame delimiter, keep remainder in buffer
    const frames = buffer.split("\n\n");
    buffer = frames.pop();
    for (const frame of frames) {
      let event = "message", data = "";
      for (const line of frame.split("\n")) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        if (line.startsWith("data:"))  data += line.slice(5).trim();
      }
      if (data && onEvent[event]) onEvent[event](JSON.parse(data));
    }
  }
}
```

> **Mobile (Android/Kotlin):** use `OkHttp` with `new Request(...).stream()` + `ResponseBodyStream`, parse the same `event:`/`data:` frames line by line. Also handle the `metadata` event (`confidence`, `confidence_note`) — render it as a small "verified / AI-generated" badge under the bubble.

### 16.4 File viewing with token query param (for PDF viewers / WebViews)

```js
const url = `${BASE_URL}/api/documents/${id}/file?token=${encodeURIComponent(tokens.access_token)}`;
window.open(url);             // or set an <iframe src={url}>
```

### 16.5 Chat screen state machine (recommended)

```
[Login] ──login──▶ [Home] ──select session──▶ [ChatScreen]
  │                       │
  └──▶ load /api/chat/sessions
  └──▶ load /api/chat/sessions/{id}/messages   (older sessions)
  └──▶ POST /api/chat {message, session_id?}   → JSON or SSE
  └──▶ DELETE /api/chat/sessions/{id}          (delete)
```
---

## 17. Object Models Checklist

Quick reference of every server object you should mirror as TS interfaces / Kotlin models:

| Object | Key fields |
|---|---|
| `User` | `id`, `name`, `email`, `created_at` |
| `TokenPair` | `access_token`, `refresh_token`, `token_type: "bearer"` |
| `ChatSession` | `id`, `user_id`, `title`, `workspace_id`, `created_at`, `updated_at` |
| `ChatMessage` | `id`, `session_id`, `user_id`, `role: "user"\|"assistant"`, `content`, `created_at` |
| `Document` | `id`, `document_id`, `user_id`, `original_filename`, `file_type`, `total_chunks`, `workspace_id`, `status`, `uploaded_at` |
| `DocStatus` | `document_id`, `status`, `status_message`, `progress: 0\|60\|100`, `total_chunks` |
| `Workspace` | `id`, `user_id`, `name`, `description`, `document_ids[]`, `status`, `total_chunks`, `created_at`, `updated_at` |
| `Memory` | `id`, `memory_id`, `title`, `key`, `content`, `value`, `category`, `created_at`, `updated_at` |
| `InterestNode` | `id`, `label`, `category`, `weight`, `last_referenced` |
| `InterestEdge` | `id`, `source`, `target`, `relation`, `weight` |
| `InterestGraph` | `is_cold_start`, `total_nodes`, `total_edges`, `category_distribution{}`, `nodes[]`, `edges[]`, `mermaid` |
| `AskResult` | `answer`, `sources[]`, `summarized: bool`, (`summary` for workspace summarize) |
| `SSE` | events: `delta{text}` • `sources{sources[]}` • `done{session_id?}` • `error{detail}` |
| `Health` | `status`, `mongodb`, `ollama` |

---

## Appendix A — Quick endpoint matrix

| # | Method | Path | Auth | Streaming |
|---|---|---|---|---|
| 1 | POST | `/api/auth/register` | ❌ | – |
| 2 | POST | `/api/auth/login` | ❌ | – |
| 3 | POST | `/api/auth/refresh` | ❌ | – |
| 4 | POST | `/api/auth/logout` | ❌ | – |
| 5 | GET | `/api/auth/me` | ✅ | – |
| 6 | GET | `/api/health` | ❌ | – |
| 7 | GET | `/api/health/ollama` | ❌ | – |
| 8 | GET | `/api/health/mongodb` | ❌ | – |
| 9 | POST | `/api/chat` = `/api/chat/message` | ✅ | ✅ |
| 10 | GET | `/api/chat/sessions` | ✅ | – |
| 11 | GET | `/api/chat/sessions/{id}/messages` | ✅ | – |
| 12 | DELETE | `/api/chat/sessions/{id}` | ✅ | – |
| 13 | POST | `/api/documents/upload` (multipart) | ✅ | – |
| 14 | POST | `/api/documents/text` | ✅ | – |
| 15 | GET | `/api/documents` | ✅ | – |
| 16 | GET | `/api/documents/{id}` | ✅ | – |
| 17 | GET | `/api/documents/{id}/status` | ✅ | – |
| 18 | GET | `/api/documents/{id}/chunks` | ✅ | – |
| 19 | GET | `/api/documents/{id}/file` = `/view` | ✅ (header/query) | – |
| 20 | GET | `/api/documents/{id}/download` | ✅ (header/query) | – |
| 21 | DELETE | `/api/documents/{id}` | ✅ | – |
| 22 | POST | `/api/documents/{id}/ask` | ✅ | ✅ |
| 23 | POST | `/api/workspaces` | ✅ | – |
| 24 | GET | `/api/workspaces` | ✅ | – |
| 25 | GET | `/api/workspaces/{id}` | ✅ | – |
| 26 | PUT | `/api/workspaces/{id}` | ✅ | – |
| 27 | DELETE | `/api/workspaces/{id}` | ✅ | – |
| 28 | POST | `/api/workspaces/{id}/documents/{docId}` | ✅ | – |
| 29 | DELETE | `/api/workspaces/{id}/documents/{docId}` | ✅ | – |
| 30 | GET | `/api/workspaces/{id}/documents` | ✅ | – |
| 31 | GET | `/api/workspaces/{id}/offline-index` | ✅ | – |
| 32 | POST | `/api/workspaces/{id}/ask` | ✅ | ✅ |
| 33 | POST | `/api/workspaces/{id}/summarize` | ✅ | ✅ |
| 34 | POST | `/api/workspaces/{id}/mindmap` | ✅ | – |
| 35 | POST | `/api/memories` = `/api/memory` | ✅ | – |
| 36 | GET | `/api/memories` = `/api/memory` | ✅ | – |
| 37 | GET | `/api/memories/search` (and POST) | ✅ | – |
| 38 | GET | `/api/memories/{id}` | ✅ | – |
| 39 | PUT | `/api/memories/{id}` | ✅ | – |
| 40 | DELETE | `/api/memories/{id}` | ✅ | – |
| 41 | GET | `/api/user/interest-graph` = `/graph` = `/user-graph` | ✅ | – |
| 42 | GET | `/api/user/interests` | ✅ | – |
| 43 | POST | `/api/user/interests` | ✅ | – |
| 44 | DELETE | `/api/user/interest-graph/nodes/{nodeId}` | ✅ | – |
| 45 | POST | `/api/user/interest-graph/reset` | ✅ | – |
| 46 | POST | `/api/automation/execute` | ✅ | – |
| 47 | GET | `/api/automation/history` | ✅ | – |
| 48 | POST | `/api/mobile/notes/sync` | ✅ | – |
| 49 | POST | `/api/mobile/notifications/sync` | ✅ | – |
| 50 | POST | `/api/mobile/geofence/extract` | ✅ | – |
| 51-54 | POST | `/api/stream/*` (deprecated) | ✅ | ✅ |

---

*End of API documentation — generated from backend source code (`routers/*.py`, `schemas/*.py`).*