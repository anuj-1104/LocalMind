# LocalMind AI

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Python](https://img.shields.io/badge/Backend-FastAPI%20%2B%20Python-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Android](https://img.shields.io/badge/Mobile-Android%20%2F%20React%20Native-3DDC84?logo=android&logoColor=white)](https://developer.android.com/)
[![Ollama](https://img.shields.io/badge/Inference-Ollama%20%2F%20llama.cpp-111827)](https://ollama.com/)
[![Privacy](https://img.shields.io/badge/Privacy-100%25%20Offline%20%26%20Local-2563EB)](#architecture-overview)

**LocalMind AI** is a 100% offline, privacy-preserving personal document intelligence and Retrieval-Augmented Generation (RAG) assistant. Designed to run completely air-gapped without cloud API dependencies, it lets you ingest personal documents, perform hybrid semantic + keyword search, and chat with your files locally across mobile and desktop environments.

---

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Key Features](#key-features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [1. Clone the Repository](#1-clone-the-repository)
  - [2. Local LLM Setup (Ollama)](#2-local-llm-setup-ollama)
  - [3. Backend Setup (FastAPI)](#3-backend-setup-fastapi)
  - [4. Mobile Client Setup](#4-mobile-client-setup)
- [API Reference](#api-reference)
- [Privacy & Security](#privacy--security)
- [Contributing](#contributing)
- [Author](#author)
- [License](#license)

---

## Architecture Overview

LocalMind AI operates on a decoupled, local-first architecture so sensitive documents never leave your network or device:

1. **Document Ingestion & Indexing:** Uploaded files are parsed, chunked, and embedded locally using `sentence-transformers/all-MiniLM-L6-v2`.
2. **Hybrid Retrieval Engine:** Combines dense vector similarity search (**FAISS**) with lexical keyword matching (**BM25**) to retrieve the most relevant document context dynamically.
3. **Local Inference Layer:** Generates grounded answers strictly from retrieved user documents via **Ollama** (e.g., `gemma3:4b`, `llama3.2:1b`) or on-device **llama.cpp** native C++ JNI bindings.
4. **Client Interface:** Cross-platform mobile client providing real-time chat, document management, and zero-cloud query execution.

---

## Key Features

- **100% Offline & Air-Gapped:** Zero external LLM API calls, telemetry, or cloud storage dependencies.
- **Hybrid RAG Pipeline:** Merges FAISS vector search with BM25 lexical scoring for high-precision retrieval across personal PDFs and notes.
- **Dynamic Document Context:** Strictly grounded in user-uploaded files with no hardcoded documents or static placeholder data.
- **Multi-Engine Local Inference:** Supports local server inference via Ollama as well as native on-device execution through `llama.cpp` JNI bindings.
- **Lightweight Embeddings:** Fast, CPU-friendly local vectorization powered by `all-MiniLM-L6-v2`.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend API** | Python 3.10+, FastAPI, Uvicorn |
| **Retrieval & Search** | FAISS, BM25, `sentence-transformers/all-MiniLM-L6-v2` |
| **Local LLM Runtime** | Ollama (`gemma3:4b`, `llama3.2:1b`), `llama.cpp` (C++ / JNI) |
| **Mobile Client** | Android (Java/XML), React Native, TypeScript |

---

## Project Structure

```text
LocalMind/
├── backend/                    # FastAPI server & Hybrid RAG pipeline
│   ├── app/
│   │   ├── api/                # REST endpoints (ingest, query, health)
│   │   ├── core/               # Config, embeddings, and LLM client
│   │   ├── rag/                # Document chunking, FAISS index, BM25 retriever
│   │   └── main.py             # FastAPI application entry point
│   └── requirements.txt
│
├── mobile/                     # Android / React Native client
│   ├── android/                # Native Android project & llama.cpp JNI bindings
│   ├── src/                    # Screens, components, and API hooks
│   └── package.json
│
└── README.md
```

---

## Getting Started

### Prerequisites

- **Python** 3.10+
- **Node.js** 18+ *(for React Native client)*
- **Android Studio / JDK 17** *(for Android build & native JNI)*
- **Ollama** installed locally ([ollama.com](https://ollama.com/))

### 1. Clone the Repository

```bash
git clone [https://github.com/anuj-1104/LocalMind.git](https://github.com/anuj-1104/LocalMind.git)
cd LocalMind
```

### 2. Local LLM Setup (Ollama)

Pull a lightweight local model (choose based on your hardware):

```bash
# Recommended balanced model
ollama pull gemma3:4b

# Ultra-lightweight option for constrained hardware
ollama pull llama3.2:1b
```

Verify Ollama is running:

```bash
ollama serve
```

### 3. Backend Setup (FastAPI)

```bash
cd backend
python -m venv venv

# Activate virtual environment
# Windows (PowerShell):
.\venv\Scripts\Activate.ps1
# macOS/Linux:
source venv/bin/activate

pip install -r requirements.txt
```

Create a `.env` file in `backend/`:

```env
OLLAMA_BASE_URL=http://localhost:11434
LLM_MODEL=gemma3:4b
EMBEDDING_MODEL=sentence-transformers/all-MiniLM-L6-v2
VECTOR_STORE_PATH=./storage/faiss_index
```

Start the FastAPI server:

```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### 4. Mobile Client Setup

```bash
cd mobile
npm install
```

Update your local server IP in the client configuration (e.g., `http://<YOUR_LOCAL_IP>:8000`), then run on a connected Android device or emulator:

```bash
npm run android
```

---

## API Reference

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Verify backend and local LLM runtime status |
| `POST` | `/api/documents/upload` | Ingest, chunk, and index a user document into FAISS + BM25 |
| `POST` | `/api/chat/query` | Execute a hybrid RAG query against indexed documents |
| `DELETE` | `/api/documents/{id}` | Remove a document and purge its vectors from local storage |

---

## Privacy & Security

- **Local-Only Processing:** All document parsing, embedding generation, vector indexing, and LLM inference happen exclusively on your machine or local network.
- **No External Data Transmission:** No document text or prompts are sent to third-party cloud providers.

---

## Contributing

Contributions are welcome. Follow the standard Git workflow:

1. Fork the repository.
2. Create a feature branch (`git checkout -b feature/your-feature`).
3. Commit your changes (`git commit -m "feat: add your feature"`).
4. Push to the branch (`git push origin feature/your-feature`).
5. Open a Pull Request.

---

## Author

**Anuj Dalvadi**
- GitHub: [@anuj-1104](https://github.com/anuj-1104)

---

## License

This project is licensed under the **MIT License**. See the [LICENSE](LICENSE) file for details.
