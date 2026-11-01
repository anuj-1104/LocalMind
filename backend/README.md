# LocalMind AI — Backend

A privacy-preserving, fully offline multimodal AI backend built with FastAPI, MongoDB, and Ollama. It features local RAG (Retrieval-Augmented Generation), chat memory, document workspaces, and custom automations without relying on any external cloud APIs.

## 1. Requirements

- Python 3.11 or 3.12
- MongoDB Community Server (running locally)
- Ollama (running locally)

## 2. Setup

### Step 1 — Check Python
```powershell
python --version
```

### Step 2 — Create a virtual environment
```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
```
*(macOS/Linux: `source .venv/bin/activate`)*

### Step 3 — Install dependencies
```powershell
pip install -r requirements.txt
```

### Step 4 — Install & start MongoDB
Verify it's running:
```powershell
mongosh
```

### Step 5 — Install Ollama
Verify:
```powershell
ollama --version
```

### Step 6 — Pull the local model
By default, the backend expects a model to be available in Ollama (e.g., `llama3.2:3b` or `qwen2.5:3b` depending on your preference).
```powershell
ollama pull llama3.2:3b
```
*(You can change the default model in your `.env` file.)*

### Step 7 — Create your `.env` file
```powershell
copy .env.example .env
```
Edit `.env` and set a real `JWT_SECRET_KEY` and your preferred `OLLAMA_MODEL`.

### Step 8 — Run the API
If you encounter Application Control policy errors running `uvicorn` directly, use the Python module runner instead:
```powershell
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### Step 9 — Open Swagger docs
Visit the automatically generated OpenAPI docs:
```
http://127.0.0.1:8000/docs
```

## 3. First run notes

- The `sentence-transformers/all-MiniLM-L6-v2` model must already exist in the local Hugging Face cache before starting offline. The backend never downloads models or contacts external services at runtime.
- If MongoDB or Ollama are not running, the API still starts; endpoints that depend on them will return a clear `503` error instead of crashing.

## 4. Project structure

- `app/main.py` — Application entrypoint, CORS, global error handlers
- `app/routers/` — Routes for Auth, Chat, Documents, Workspaces, Memory, Automations, Health
- `app/services/` — Business logic (`ollama_service`, `document_service`, `rag_service`, `automation_service`)
- `app/models/` & `app/schemas/` — MongoDB document builders and Pydantic request/response validation
- `app/core/` — Security (JWT authentication + password hashing) and logging configuration
- `app/utils/` — Helper utilities for ObjectId validation and file management
- `app/config.py` — Environment variable loading and application settings

## 5. RAG + Workspaces

The backend supports **workspaces** — groups of documents you can query as a collective context.
Upload documents, attach them to a workspace, and ask questions across *all* of them using a fast FAISS index.

### Document Routes
| Method | Path | Description |
|---|---|---|
| POST | `/api/documents/upload` | Upload + index (multipart `file`, optional `workspace_id`) |
| GET | `/api/documents` | List my documents |
| GET | `/api/documents/{id}` | Get a specific document |
| DELETE | `/api/documents/{id}` | Delete document and remove from FAISS index |
| POST | `/api/documents/{id}/ask` | Ask a question (or summarize) specific to this document |

### Workspace Routes
| Method | Path | Description |
|---|---|---|
| POST | `/api/workspaces` | Create a workspace (`name`, `description`) |
| GET | `/api/workspaces` | List my workspaces |
| GET | `/api/workspaces/{id}` | Get a workspace details |
| PUT | `/api/workspaces/{id}` | Update workspace |
| DELETE | `/api/workspaces/{id}` | Delete workspace (keeps documents) |
| POST | `/api/workspaces/{id}/documents/{document_id}` | Attach document to workspace |
| DELETE | `/api/workspaces/{id}/documents/{document_id}` | Detach document |
| GET | `/api/workspaces/{id}/documents` | List documents in workspace |
| POST | `/api/workspaces/{id}/ask` | Ask a question across all documents in workspace |
| POST | `/api/workspaces/{id}/summarize` | Summarize the workspace |

### Chat with RAG
`POST /api/chat/message` accepts an optional `workspace_id`. When set, every message is answered from the workspace's documents (RAG), and the response includes `uses_rag: true` and a `sources` array.

### Advanced Air-Gapped RAG Architecture

The RAG pipeline is built for 100% offline, air-gapped execution with zero cloud telemetry.

```mermaid
flowchart TD
    A["User Query (Voice or Text)"] --> B{"Query Router"}
    B -->|"Chit-Chat"| C["Direct LLM Response"]
    B -->|"Summary"| D["Diverse Document Sampling"]
    B -->|"Complex / Multi-Part"| E["Query Decomposition & Multi-Query"]
    B -->|"Factual Lookup"| F["History-Aware Query Reformulation"]
    
    F --> G["Stage 1: Hybrid Candidate Retrieval"]
    E --> G
    
    subgraph S1["Stage 1: Fast Candidate Pool (k=30)"]
        G --> H["Dense Vector Search (FAISS IP / HNSW)"]
        G --> I["Sparse Lexical Search (BM25Okapi Cached)"]
        H --> J["Reciprocal Rank Fusion (RRF k=60)"]
        I --> J
    end
    
    J --> K["Stage 2: Cross-Encoder Reranker & MMR"]
    
    subgraph S2["Stage 2: Deep Grounding & Verification"]
        K --> L{"Relevance Gate"}
        L -->|"Below Floor"| M["Corrective Term Retry"]
        M -->|"Still Weak"| N["Abstain: Not Found in Documents"]
        L -->|"Confident"| O["Context Packing (Lost-in-the-Middle)"]
        O --> P["Local LLM Answer Generation (Qwen/Ollama)"]
        P --> Q["Citation Sanitization & Grounding Confidence"]
    end
    
    Q --> R["SSE Stream / JSON Response + Provenance"]
```

### RAG Tuning & Configuration Flags (`config.py` / `.env`)

| Variable | Default | Phase | Description |
|---|---|---|---|
| `RAG_TOKEN_AWARE_CHUNKING` | `true` | Phase 1 | Token-bounded sliding window ensuring chunks never exceed model `max_seq_length`. |
| `RAG_CONTENT_HASHING` | `true` | Phase 1 | SHA-256 chunk hashing to skip redundant embedding for duplicate files. |
| `RAG_RERANKER_ENABLED` | `true` | Phase 2 | Stage 2 cross-encoder reranker for high precision top-5 evidence selection. |
| `RAG_RERANKER_MODEL` | `cross-encoder/ms-marco-MiniLM-L-6-v2` | Phase 2 | Hugging Face cross-encoder model loaded with `local_files_only=True`. |
| `RAG_STAGE1_K` | `30` | Phase 2 | Initial candidate pool size retrieved via RRF before cross-encoder reranking. |
| `RAG_MMR_ENABLED` | `false` | Phase 2 | Maximal Marginal Relevance (MMR) diversification for multi-angle queries. |
| `RAG_QUERY_ROUTER_ENABLED` | `true` | Phase 3 | Automatic intent router classifying chit-chat, summaries, and factual lookups. |
| `RAG_QUERY_REWRITE_ENABLED` | `true` | Phase 3 | History-aware query rewriting with Ollama and LRU response cache. |
| `RAG_RELEVANCE_GATE_ENABLED` | `true` | Phase 4 | Strict anti-hallucination gate: retries once with key terms, then abstains if below floor. |
| `RAG_CITATION_VALIDATION_ENABLED` | `true` | Phase 4 | Post-generation sanitizer removing hallucinated or out-of-range `[n]` citations. |
| `RAG_HNSW_THRESHOLD` | `20000` | Phase 5 | Auto-switches from `IndexFlatIP` to `IndexHNSWFlat` above this chunk threshold. |
| `RAG_CACHE_RETRIEVAL_RESULTS` | `true` | Phase 5 | LRU retrieval cache keyed by workspace, query hash, and index file version. |
| `RAG_ENCRYPTION_AT_REST` | `false` | Phase 5 | Optional encryption at rest for index artifacts. |

### Index Migration Script
If embedding models or chunk boundaries are changed, existing indexes can be safely updated using:
```powershell
python scripts/rebuild_all_indices.py
```

### Model Split (Fast vs Deep)
- `OLLAMA_MODEL_FAST` — Used for plain chat interactions.
- `OLLAMA_MODEL_DEEP` — Preferred for RAG answers & summarization logic. Falls back to fast model if not configured.

## 6. Automations

Allows users to define custom prompts/tasks that act on specific inputs or schedules.
Available endpoints under `/api/automations` provide CRUD operations and execution controls for custom AI workflows.
