<div align="center">

# 🧠 LocalMind AI

### Offline Advanced RAG Application for Android & React Native Powered by Ollama

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Advanced RAG](https://img.shields.io/badge/Architecture-Advanced%20RAG-7C3AED)](#%EF%B8%8F-advanced-rag--reranking-pipeline)
[![Ollama](https://img.shields.io/badge/LLM%20Runtime-Ollama-111827?logo=ollama&logoColor=white)](https://ollama.com/)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React Native](https://img.shields.io/badge/Mobile-React%20Native-61DAFB?logo=react&logoColor=black)](https://reactnative.dev/)
[![Android](https://img.shields.io/badge/Platform-Android-3DDC84?logo=android&logoColor=white)](https://developer.android.com/)
[![BM25 + Reranking](https://img.shields.io/badge/Retrieval-FAISS%20%2B%20BM25%20%2B%20Reranking-2563EB)](#%EF%B8%8F-advanced-rag--reranking-pipeline)

A 100% offline, privacy-first **Advanced RAG (Retrieval-Augmented Generation) Application** built for **Android** and **React Native**. LocalMind AI combines **Ollama** local LLM inference, **FAISS** dense vector search, **BM25** sparse lexical retrieval, and **Reranking** to deliver accurate, grounded answers from your personal documents—completely air-gapped with zero cloud dependencies.

</div>

---

## 📖 Table of Contents

- [Overview](#-overview)
- [System Architecture](#️-system-architecture)
- [Advanced RAG & Reranking Pipeline](#️-advanced-rag--reranking-pipeline)
- [Android & React Native Application](#-android--react-native-application)
- [Ollama Model & Hardware Benchmarks](#-ollama-model--hardware-benchmarks)
- [Project Structure](#-project-structure)
- [Getting Started](#-getting-started)
- [API Reference](#-api-reference)
- [Privacy & Security Model](#-privacy--security-model)
- [Troubleshooting](#️-troubleshooting)
- [Roadmap](#️-roadmap)
- [Contributing](#-contributing)
- [License](#-license)

---

## 🧠 Overview

**LocalMind AI** is a production-grade, local-first personal document intelligence **application**. Unlike cloud-based AI wrappers that send sensitive PDFs, notes, and personal records to external APIs, LocalMind executes **document ingestion, chunking, FAISS + BM25 hybrid retrieval, neural reranking, and Ollama LLM inference 100% locally**.

Designed for seamless cross-device workflows, the **React Native** and **Android** mobile application connects directly to your local FastAPI + **Ollama** backend over LAN—or runs air-gapped on-device via native `llama.cpp` C++ JNI bindings.

---

## 🏗️ System Architecture

```mermaid
flowchart TB
    subgraph Mobile ["📱 Mobile Application (React Native + Android)"]
        UI[Chat & Document Manager UI]
        JNI[Optional: Native Android llama.cpp JNI]
    end

    subgraph API ["⚡ FastAPI Orchestration Layer"]
        Ingest[Document Ingestion Pipeline]
        QueryAPI[Advanced RAG Query Controller]
    end

    subgraph AdvancedRAG ["🔍 Advanced RAG Engine"]
        Chunker[Semantic Text Chunker]
        Embed["Embeddings (all-MiniLM-L6-v2)"]
        FAISS[(FAISS Dense Vector Index)]
        BM25[(BM25 Sparse Lexical Index)]
        RRF[Reciprocal Rank Fusion]
        Reranker[Cross-Encoder Reranker]
    end

    subgraph Inference ["🤖 Local LLM Runtime (Ollama)"]
        Ollama["Ollama Server (gemma3:4b / llama3.2:1b)"]
    end

    UI -->|Upload PDF/TXT| Ingest
    Ingest --> Chunker
    Chunker --> Embed --> FAISS
    Chunker --> BM25

    UI -->|User Prompt| QueryAPI
    QueryAPI -->|Dense Semantic Search| FAISS
    QueryAPI -->|Sparse Keyword Search| BM25
    FAISS --> RRF
    BM25 --> RRF
    RRF -->|Candidate Pool| Reranker
    Reranker -->|Top-K Reranked Context| Ollama
    Ollama -->|Streamed Grounded Response + Citations| UI
    UI -.->|Air-Gapped On-Device Mode| JNI
```

---

## ⚙️ Advanced RAG & Reranking Pipeline

Basic vector-only RAG often fails on exact identifiers (invoice numbers, dates, technical terms) and suffers from noisy top-K context. LocalMind AI implements a multi-stage **Advanced RAG** pipeline:

1. **Dynamic Document Ingestion & Chunking:** User-uploaded files are parsed and split into overlapping semantic chunks with rich metadata (filename, page number, chunk ID).
2. **Dense Vector Search (FAISS):** Chunks are embedded locally using `sentence-transformers/all-MiniLM-L6-v2` (384-dimensional vectors) and indexed in FAISS for fast semantic similarity search.
3. **Sparse Lexical Search (BM25):** Exact keyword matching via **BM25** captures domain-specific terms, acronyms, and exact phrases that dense embeddings can miss.
4. **Hybrid Fusion (RRF):** Candidate results from FAISS and **BM25** are merged using Reciprocal Rank Fusion (RRF) to create a high-recall candidate pool.
5. **Neural Reranking:** A local **Reranking** stage (Cross-Encoder / relevance scorer) re-evaluates the fused candidates against the exact user query, promoting the highest-precision passages to the top.
6. **Grounded Generation (Ollama):** Only the top reranked chunks are injected into the **Ollama** prompt, strictly grounding the LLM in your uploaded documents and eliminating hallucinations.

---

## 📱 Android & React Native Application

The mobile **application** is built with **React Native** and native **Android** modules to provide a fast, responsive chat and document management experience:

- **Cross-Platform UI (React Native):** Clean chat interface, real-time document picker, indexed file manager, and inline source citations.
- **Native Android Capabilities:** Optimized Android build pipeline (Gradle / JDK 17) with support for local LAN discovery and optional on-device `llama.cpp` JNI inference.
- **Zero-Cloud Connectivity:** Communicates directly with your local FastAPI + **Ollama** server over Wi-Fi without requiring internet access.

---

## 📊 Ollama Model & Hardware Benchmarks

Select the **Ollama** model that best matches your hardware's RAM and compute profile:

| Ollama Model | Quantization | RAM Required | Speed (CPU / Mobile) | Best Use Case |
| :--- | :--- | :--- | :--- | :--- |
| **`llama3.2:1b`** | `Q4_K_M` | ~1.5 GB | Very Fast | On-device Android (`llama.cpp`), low-RAM laptops |
| **`gemma3:4b`** | `Q4_K_M` | ~4.0 GB | Fast | Balanced Advanced RAG reasoning & Q&A *(Recommended)* |
| **`llama3.1:8b`** | `Q4_K_M` | ~6.5 GB | Moderate | Complex multi-document synthesis on desktop/GPU |

---

## 📁 Project Structure

```text
LocalMind/
├── backend/                        # FastAPI server & Advanced RAG engine
│   ├── app/
│   │   ├── api/
│   │   │   ├── routes_chat.py      # Query, streaming, and citation endpoints
│   │   │   ├── routes_docs.py      # Document upload, listing, and deletion
│   │   │   └── routes_health.py    # Runtime & Ollama health checks
│   │   ├── core/
│   │   │   ├── config.py           # Environment & model configuration
│   │   │   ├── embeddings.py       # Local MiniLM embedding loader
│   │   │   └── llm_client.py       # Ollama inference client
│   │   ├── rag/
│   │   │   ├── chunker.py          # PDF/text parser & recursive chunker
│   │   │   ├── faiss_store.py      # Persistent FAISS vector index manager
│   │   │   ├── bm25_store.py       # BM25 sparse lexical index manager
│   │   │   ├── reranker.py         # Cross-encoder reranking module
│   │   │   └── hybrid_retriever.py # FAISS + BM25 + Reranking pipeline
│   │   └── main.py                 # FastAPI application entry point
│   ├── storage/                    # Local persisted indexes (gitignored)
│   └── requirements.txt
│
├── mobile/                         # React Native + Android application
│   ├── android/                    # Native Android project & llama.cpp JNI bindings
│   ├── src/
│   │   ├── api/                    # Local FastAPI client
│   │   ├── components/             # Chat bubbles, file pickers, source citations
│   │   └── screens/                # ChatScreen, DocumentsScreen, SettingsScreen
│   └── package.json
│
└── README.md
```

---

## 🚀 Getting Started

### Prerequisites

- **Python** `3.10+`
- **Node.js** `18+` *(for React Native)*
- **Android Studio & JDK 17** *(for Android builds / C++ NDK)*
- **Ollama** installed locally ([ollama.com](https://ollama.com/))

### 1. Clone the Repository

```bash
git clone https://github.com/anuj-1104/LocalMind.git
cd LocalMind
```

### 2. Pull & Start Local LLM (Ollama)

```bash
# Pull the recommended local model
ollama pull gemma3:4b

# Start the local Ollama inference server
ollama serve
```

### 3. Configure & Run Backend (FastAPI + Advanced RAG)

```bash
cd backend
python -m venv venv

# Activate virtual environment
# Windows (PowerShell):
.\venv\Scripts\Activate.ps1
# macOS / Linux:
source venv/bin/activate

pip install -r requirements.txt
```

Create a `.env` file in `backend/`:

```env
OLLAMA_BASE_URL=http://localhost:11434
LLM_MODEL=gemma3:4b
EMBEDDING_MODEL=sentence-transformers/all-MiniLM-L6-v2
RERANKER_MODEL=cross-encoder/ms-marco-MiniLM-L-6-v2
VECTOR_STORE_PATH=./storage/faiss_index
CHUNK_SIZE=512
CHUNK_OVERLAP=64
TOP_K_RESULTS=5
```

Launch the FastAPI server:

```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Interactive Swagger API docs will be available at `http://localhost:8000/docs`.

### 4. Run the Android / React Native Application

```bash
cd ../mobile
npm install
```

Set your local FastAPI server LAN IP in the mobile environment config (e.g., `http://192.168.1.X:8000`), then launch on a connected **Android** device or emulator:

```bash
npm run android
```

---

## 📡 API Reference

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Check FastAPI status, embedding/reranker models, and Ollama connectivity |
| `POST` | `/api/documents/upload` | Upload, chunk, and index a user document into FAISS + BM25 |
| `GET` | `/api/documents` | List all currently indexed local documents |
| `DELETE` | `/api/documents/{doc_id}` | Delete a document and purge its vectors and BM25 tokens from storage |
| `POST` | `/api/chat/query` | Execute an Advanced RAG query (FAISS + BM25 + Reranking + Ollama) |

### Example Query Payload (`POST /api/chat/query`)

**Request:**

```json
{
  "query": "What are the key deadlines mentioned in my project proposal?",
  "top_k": 5,
  "use_hybrid": true,
  "use_reranker": true
}
```

**Response:**

```json
{
  "answer": "According to your uploaded proposal, the alpha prototype is due on March 15 and the final submission is scheduled for April 30.",
  "sources": [
    {
      "document": "project_proposal.pdf",
      "page": 3,
      "rerank_score": 0.94
    }
  ],
  "latency_ms": 642
}
```

---

## 🔒 Privacy & Security Model

- **Zero External Egress:** No outbound API calls to OpenAI, Anthropic, Google, or telemetry services.
- **Dynamic User-Only Context:** Strictly operates on user-supplied files—no preloaded or hardcoded third-party datasets.
- **Instant Data Purge:** Deleting a document immediately removes its raw file, FAISS embeddings, and BM25 index entries from disk.

---

## 🛠️ Troubleshooting

- **Android app cannot reach FastAPI:** Ensure both devices are on the same Wi-Fi network, run Uvicorn with `--host 0.0.0.0`, and allow port `8000` through your OS firewall.
- **Ollama connection refused:** Verify `ollama serve` is running and `OLLAMA_BASE_URL` matches `http://localhost:11434`.
- **High memory usage during indexing or reranking:** Switch `LLM_MODEL` to `llama3.2:1b` or reduce `CHUNK_SIZE` in `.env`.

---

## 🗺️ Roadmap

- [x] Offline FastAPI backend with FAISS + BM25 hybrid retrieval
- [x] Advanced RAG pipeline with neural reranking
- [x] Local LLM inference via Ollama (`gemma3:4b` / `llama3.2:1b`)
- [x] React Native & Android mobile application integration
- [ ] Full on-device GGUF model management via `llama.cpp` JNI
- [ ] OCR support for scanned PDFs and images
- [ ] Multi-collection workspaces & encrypted local vector storage

---

## 🤝 Contributing

Contributions are welcome! Follow the standard Git workflow:

1. Fork the repository.
2. Create a feature branch (`git checkout -b feat/your-feature`).
3. Commit your changes (`git commit -m "feat: add your feature"`).
4. Push to the branch (`git push origin feat/your-feature`).
5. Open a Pull Request.

---

## 👤 Author

**Anuj Dalvadi**
- GitHub: [@anuj-1104](https://github.com/anuj-1104)

---

## 📝 License

Distributed under the **MIT License**. See [`LICENSE`](LICENSE) file for more information.
