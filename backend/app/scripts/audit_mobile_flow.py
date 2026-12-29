import requests
import time
import json
import uuid

BASE = 'http://127.0.0.1:8000'
results = []

def record(step, status_code, elapsed, passed, details=''):
    res_str = 'PASS' if passed else 'FAIL'
    time_ms = round(elapsed * 1000, 1)
    results.append({
        'step': step,
        'status': status_code,
        'time_ms': time_ms,
        'result': res_str,
        'details': details
    })
    print(f"[{res_str}] {step:25s} | HTTP {status_code} | {time_ms} ms | {details}")

email = f"mobile_audit_{uuid.uuid4().hex[:6]}@example.com"
password = "TestPassword123!"

# 1. Register
t0 = time.perf_counter()
r = requests.post(f"{BASE}/api/auth/register", json={"name": "Mobile User", "email": email, "password": password})
record("Register", r.status_code, time.perf_counter() - t0, r.status_code == 200 and r.json().get("success"))

# 2. Login
t0 = time.perf_counter()
r = requests.post(f"{BASE}/api/auth/login", json={"email": email, "password": password})
login_data = r.json().get("data", {}) if r.status_code == 200 else {}
token = login_data.get("access_token")
record("Login", r.status_code, time.perf_counter() - t0, r.status_code == 200 and bool(token))

headers = {"Authorization": f"Bearer {token}"}

# 3. Upload Sample Document
sample_text = """LocalMind AI Technical Architecture Overview
LocalMind AI is a private, sovereign on-device RAG assistant designed for mobile and desktop systems.
Key Specifications:
- Vector Database: FAISS with cosine similarity.
- Embedding Model: sentence-transformers/all-MiniLM-L6-v2 running on CPU.
- Local LLM: Qwen 2.5 1.5B running on local Ollama runtime port 11434.
- Primary Database: Embedded SQLite in WAL mode.
- Context Window: 4096 tokens with low temperature 0.2.
- Air-Gap Policy: Strict zero external internet dependency.
"""
files = {"file": ("architecture_spec.txt", sample_text.encode("utf-8"), "text/plain")}
t0 = time.perf_counter()
r = requests.post(f"{BASE}/api/documents/upload", files=files, headers=headers)
doc_data = r.json().get("data", {}) if r.status_code == 200 else {}
doc_id = doc_data.get("_id")
record("Upload Document", r.status_code, time.perf_counter() - t0, r.status_code == 200 and bool(doc_id), f"doc_id={doc_id}")

# 4. Poll status until ready
ready = False
poll_start = time.perf_counter()
status = "unknown"
for _ in range(30):
    r = requests.get(f"{BASE}/api/documents/{doc_id}/status", headers=headers)
    status = r.json().get("data", {}).get("status")
    if status == "ready":
        ready = True
        break
    time.sleep(0.5)
record("Poll Status (ready)", r.status_code, time.perf_counter() - poll_start, ready, f"status={status}")

# 5. Ask question on document
t0 = time.perf_counter()
r = requests.post(f"{BASE}/api/documents/{doc_id}/ask", json={"question": "What vector database and embedding model are used?"}, headers=headers)
ans_data = r.json().get("data", {}) if r.status_code == 200 else {}
ans_text = ans_data.get("answer", "")
record("Ask Document (RAG)", r.status_code, time.perf_counter() - t0, r.status_code == 200 and "FAISS" in ans_text, f"preview={ans_text[:60]}...")

# 6. Direct LLM Chat (no documents)
t0 = time.perf_counter()
r = requests.post(f"{BASE}/api/chat", json={"message": "Give me three primary colors in one brief sentence."}, headers=headers)
chat_data = r.json().get("data", {}) if r.status_code == 200 else {}
chat_text = chat_data.get("response", "")
session_id = chat_data.get("session_id")
record("Direct LLM Chat", r.status_code, time.perf_counter() - t0, r.status_code == 200 and bool(chat_text), f"preview={chat_text[:60]}...")

# 7. Streaming Chat (SSE)
t0 = time.perf_counter()
r = requests.post(f"{BASE}/api/stream/chat", json={"message": "Count from 1 to 3."}, headers=headers, stream=True)
deltas = []
for line in r.iter_lines():
    line_str = line.decode("utf-8", errors="ignore") if isinstance(line, bytes) else line
    if line_str.startswith("data:") and "text" in line_str:
        try:
            d = json.loads(line_str[5:].strip())
            if "text" in d:
                deltas.append(d["text"])
        except Exception:
            pass
stream_text = "".join(deltas)
record("Streaming Chat (SSE)", r.status_code, time.perf_counter() - t0, r.status_code == 200 and len(deltas) > 0, f"streamed_tokens={len(deltas)}")

# 8. Chat History
t0 = time.perf_counter()
r = requests.get(f"{BASE}/api/chat/sessions", headers=headers)
sessions = r.json().get("data", []) if r.status_code == 200 else []
msgs = []
if session_id:
    r_msg = requests.get(f"{BASE}/api/chat/sessions/{session_id}/messages", headers=headers)
    msgs = r_msg.json().get("data", []) if r_msg.status_code == 200 else []
record("Chat History", r.status_code, time.perf_counter() - t0, r.status_code == 200 and len(msgs) > 0, f"sessions={len(sessions)}, msgs={len(msgs)}")

# 9. Logout
t0 = time.perf_counter()
r = requests.post(f"{BASE}/api/auth/logout", headers=headers)
record("Logout", r.status_code, time.perf_counter() - t0, r.status_code == 200, r.json().get("message", ""))
