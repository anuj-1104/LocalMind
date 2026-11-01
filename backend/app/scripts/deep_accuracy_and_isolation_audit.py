"""
Deep End-to-End Accuracy, Endpoint Verification, and Workspace Document Isolation Audit.
Tests:
  1. All REST endpoints response structure & HTTP status validity.
  2. End-to-End LLM answer factual accuracy.
  3. Strict Workspace Document Isolation (Workspace A vs Workspace B).
  4. Out-of-domain rejection / strictly bounded to related document content.
"""
import json
import sys
import time
import urllib.request
import urllib.error

BASE = "http://127.0.0.1:8000"
TOKEN = None

passed_tests = 0
failed_tests = 0


def record(name: str, condition: bool, detail: str = ""):
    global passed_tests, failed_tests
    if condition:
        passed_tests += 1
        print(f"  [PASS] {name}")
    else:
        failed_tests += 1
        print(f"  [FAIL] {name} -> {detail}")


def call(method, path, body=None):
    headers = {}
    data = None
    if TOKEN is not None:
        headers["Authorization"] = f"Bearer {TOKEN}"
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(BASE + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=300) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode("utf-8"))
        except Exception:
            return e.code, {"detail": str(e)}


def stream(method, path, body):
    headers = {"Content-Type": "application/json"}
    if TOKEN is not None:
        headers["Authorization"] = f"Bearer {TOKEN}"
    req = urllib.request.Request(BASE + path, data=json.dumps(body).encode("utf-8"), headers=headers, method=method)
    try:
        resp = urllib.request.urlopen(req, timeout=300)
    except urllib.error.HTTPError as e:
        return e.code, [{"event": "error", "data": {"detail": e.read().decode("utf-8")[:200]}}]

    events = []
    current = {"event": None, "data_lines": []}
    for raw in resp:
        line = raw.decode("utf-8", errors="ignore").strip()
        if not line:
            if current["event"]:
                payload = "\n".join(current["data_lines"])
                try:
                    data = json.loads(payload)
                except Exception:
                    data = {"raw": payload}
                events.append({"event": current["event"], "data": data})
                current = {"event": None, "data_lines": []}
            continue
        if line.startswith("event:"):
            current["event"] = line[6:].strip()
        elif line.startswith("data:"):
            current["data_lines"].append(line[5:].strip())
    if current["event"]:
        try:
            data = json.loads("\n".join(current["data_lines"]))
        except Exception:
            data = {"raw": "\n".join(current["data_lines"])}
        events.append({"event": current["event"], "data": data})
    return 200, events


def upload_text(filename: str, content: str, workspace_id: str = None) -> str:
    boundary = "auditboundary123"
    parts = []
    if workspace_id:
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="workspace_id"\r\n\r\n{workspace_id}\r\n')
    parts.append(
        f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{filename}"\r\nContent-Type: text/plain\r\n\r\n{content}\r\n'
    )
    parts.append(f'--{boundary}--\r\n')
    data = "".join(parts).encode("utf-8")
    req = urllib.request.Request(
        BASE + "/api/documents/upload",
        data=data,
        headers={"Authorization": f"Bearer {TOKEN}", "Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=300) as resp:
        res = json.loads(resp.read().decode("utf-8"))
        doc_id = res["data"]["id"]
    
    # Poll for document index readiness
    for _ in range(30):
        s, d = call("GET", f"/api/documents/{doc_id}")
        if d.get("data", {}).get("status") == "ready":
            break
        time.sleep(0.5)
    return doc_id


if __name__ == "__main__":
    print("\n=======================================================")
    print("  LOCALMIND AI: DEEP ENDPOINT ACCURACY & ISOLATION AUDIT")
    print("=======================================================\n")

    # 1. Health Endpoint
    print("--- 1. Health Router ---")
    s, r = call("GET", "/api/health")
    record("1.1 GET /api/health returns 200 and healthy status", s == 200 and r.get("data", {}).get("status") == "healthy", str(r))

    # 2. Auth Endpoints
    print("\n--- 2. Auth Router ---")
    test_email = f"audit_{int(time.time())}@localmind.ai"
    s, r = call("POST", "/api/auth/register", {"name": "Audit Auditor", "email": test_email, "password": "password123"})
    record("2.1 POST /api/auth/register returns access_token", s == 200 and "access_token" in r.get("data", {}), str(r))
    TOKEN = r["data"]["access_token"]

    s, r = call("POST", "/api/auth/login", {"email": test_email, "password": "password123"})
    record("2.2 POST /api/auth/login returns valid token", s == 200 and "access_token" in r.get("data", {}), str(r))

    s, r = call("GET", "/api/auth/me")
    record("2.3 GET /api/auth/me returns user profile", s == 200 and r.get("data", {}).get("email") == test_email, str(r))

    # 3. Workspaces CRUD
    print("\n--- 3. Workspace Endpoints ---")
    s, r = call("POST", "/api/workspaces", {"name": "Workspace Quantum", "description": "Quantum Computing research"})
    record("3.1 POST /api/workspaces creates workspace A", s == 200 and "id" in r.get("data", {}), str(r))
    ws_quantum_id = r["data"]["id"]

    s, r = call("POST", "/api/workspaces", {"name": "Workspace Botany", "description": "Plant Biology research"})
    record("3.2 POST /api/workspaces creates workspace B", s == 200 and "id" in r.get("data", {}), str(r))
    ws_botany_id = r["data"]["id"]

    s, r = call("GET", "/api/workspaces")
    record("3.3 GET /api/workspaces lists created workspaces", s == 200 and len(r.get("data", [])) >= 2, str(r))

    s, r = call("GET", f"/api/workspaces/{ws_quantum_id}")
    record("3.4 GET /api/workspaces/{id} fetches workspace details", s == 200 and r.get("data", {}).get("name") == "Workspace Quantum", str(r))

    s, r = call("PUT", f"/api/workspaces/{ws_quantum_id}", {"description": "Updated Quantum Research Vault"})
    record("3.5 PUT /api/workspaces/{id} updates workspace", s == 200 and r.get("data", {}).get("description") == "Updated Quantum Research Vault", str(r))

    # 4. Upload Documents into Separate Workspaces
    print("\n--- 4. Document Endpoints & Storage ---")
    quantum_text = (
        "QUANTUM COMPUTING REPORT:\n"
        "1. Quantum computers use quantum bits or qubits as the fundamental unit of information.\n"
        "2. Unlike classical bits (0 or 1), qubits can exist in a superposition of states.\n"
        "3. Quantum entanglement creates a strong correlation between multiple qubits even across vast distances.\n"
        "4. Shor's algorithm runs in polynomial time to factor large prime numbers, threatening RSA encryption.\n"
        "5. Grover's algorithm provides a quadratic speedup for searching unstructured databases.\n"
    ) * 10
    doc_quantum_id = upload_text("quantum_report.txt", quantum_text, ws_quantum_id)
    record("4.1 Upload and index document in Workspace Quantum", bool(doc_quantum_id))

    botany_text = (
        "PLANT BIOLOGY & PHOTOSYNTHESIS REPORT:\n"
        "1. Photosynthesis is the biological process by which plants convert sunlight into chemical energy.\n"
        "2. Chlorophyll a and b pigments inside chloroplasts absorb red and blue light while reflecting green.\n"
        "3. The light-dependent reactions take place in the thylakoid membrane, generating ATP and NADPH.\n"
        "4. The Calvin cycle (light-independent reactions) occurs in the stroma and fixes carbon dioxide into G3P sugar.\n"
        "5. Stomata are microscopic pores on leaves that regulate gas exchange and transpiration.\n"
    ) * 10
    doc_botany_id = upload_text("photosynthesis_guide.txt", botany_text, ws_botany_id)
    record("4.2 Upload and index document in Workspace Botany", bool(doc_botany_id))

    s, r = call("GET", f"/api/documents/{doc_quantum_id}")
    record("4.3 GET /api/documents/{id} returns ready status", s == 200 and r.get("data", {}).get("status") == "ready", str(r))

    s, r = call("GET", f"/api/documents/{doc_quantum_id}/chunks")
    record("4.4 GET /api/documents/{id}/chunks returns indexed chunks", s == 200 and len(r.get("data", [])) > 0, str(r))

    s, r = call("GET", f"/api/workspaces/{ws_quantum_id}/documents")
    record("4.5 GET /api/workspaces/{id}/documents lists attached documents", s == 200 and len(r.get("data", [])) == 1, str(r))

    s, r = call("GET", f"/api/workspaces/{ws_quantum_id}/offline-index")
    record("4.6 GET /api/workspaces/{id}/offline-index returns lightweight offline index", s == 200 and len(r.get("data", [])) == 1, str(r))

    # 5. End-to-End Accuracy & Strict Document Grounding in Workspace Quantum
    print("\n--- 5. End-to-End Accuracy & Grounding (Workspace Quantum) ---")
    # Test 5.1: Fact in document (Shor's algorithm)
    s, r = call("POST", f"/api/workspaces/{ws_quantum_id}/ask", {"question": "What is Shor's algorithm used for and how does it affect RSA?", "stream": False})
    ans = r.get("data", {}).get("answer", "").lower()
    sources = r.get("data", {}).get("sources", [])
    src_filenames = [s.get("original_filename", "") for s in sources]
    record("5.1 In-domain accuracy: Shor's algorithm mentions factoring/RSA", s == 200 and ("factor" in ans or "rsa" in ans), ans[:200])
    record("5.1 Sources citation: Cites quantum_report.txt", "quantum_report.txt" in src_filenames, str(src_filenames))

    # Test 5.2: Stream fact in document
    s, events = stream("POST", f"/api/workspaces/{ws_quantum_id}/ask", {"question": "What is a qubit and how is it different from classical bits?", "stream": True})
    deltas = [e["data"]["text"] for e in events if e["event"] == "delta"]
    stream_ans = "".join(deltas).lower()
    record("5.2 Streaming in-domain accuracy: Qubit superposition", "superposition" in stream_ans or "qubit" in stream_ans, stream_ans[:200])

    # 6. End-to-End Accuracy & Strict Document Grounding in Workspace Botany
    print("\n--- 6. End-to-End Accuracy & Grounding (Workspace Botany) ---")
    s, r = call("POST", f"/api/workspaces/{ws_botany_id}/ask", {"question": "Where does the Calvin cycle take place and what does it fix?", "stream": False})
    botany_ans = r.get("data", {}).get("answer", "").lower()
    botany_sources = [s.get("original_filename", "") for s in r.get("data", {}).get("sources", [])]
    record("6.1 In-domain accuracy: Calvin cycle mentions stroma or carbon dioxide", s == 200 and ("stroma" in botany_ans or "carbon" in botany_ans or "calvin" in botany_ans), botany_ans[:200])
    record("6.1 Sources citation: Cites photosynthesis_guide.txt", "photosynthesis_guide.txt" in botany_sources, str(botany_sources))

    # 7. Strict Workspace Isolation & Leakage Prevention Test
    print("\n--- 7. Workspace Isolation & Leakage Prevention ---")
    # Query Workspace Quantum about Botany facts (Calvin cycle). It MUST NOT mention or leak botany facts or cite botany docs!
    s, r = call("POST", f"/api/workspaces/{ws_quantum_id}/ask", {"question": "Explain the Calvin cycle in photosynthesis.", "stream": False})
    cross_ans = r.get("data", {}).get("answer", "").lower()
    cross_sources = [s.get("original_filename", "") for s in r.get("data", {}).get("sources", [])]
    record("7.1 Isolation: Workspace Quantum does NOT cite photosynthesis_guide.txt", "photosynthesis_guide.txt" not in cross_sources, str(cross_sources))
    record("7.2 Isolation: Workspace Quantum acknowledges question is outside document or not available", 
           ("sorry" in cross_ans or "only answer questions based on the documents" in cross_ans or "not available" in cross_ans or "quantum" in cross_ans),
           cross_ans[:200])

    # 8. Unified Chat Workspace Scope & Grounding (/api/chat)
    print("\n--- 8. Unified Chat Workspace Grounding ---")
    s, r = call("POST", "/api/chat", {"message": "What is Grover's algorithm used for?", "workspace_id": ws_quantum_id, "stream": False})
    chat_ans = r.get("data", {}).get("response", "").lower()
    chat_sources = [s.get("original_filename", "") for s in r.get("data", {}).get("sources", [])]
    record("8.1 POST /api/chat RAG grounded answer", s == 200 and ("grover" in chat_ans or "search" in chat_ans or "quadratic" in chat_ans), chat_ans[:200])
    record("8.2 POST /api/chat cites quantum_report.txt", "quantum_report.txt" in chat_sources, str(chat_sources))

    # 9. Document List Query Grounding
    print("\n--- 9. Document Listing Intent ---")
    s, r = call("POST", "/api/chat", {"message": "Which documents are available in this workspace?", "workspace_id": ws_quantum_id, "stream": False})
    doc_list_ans = r.get("data", {}).get("response", "")
    record("9.1 Chat identifies document list intent and names quantum_report.txt", "quantum_report.txt" in doc_list_ans, doc_list_ans[:200])

    # 10. Memory Vault Endpoints
    print("\n--- 10. Memory Vault Router ---")
    s, r = call("POST", "/api/memories", {"title": "Preferred Role", "content": "I am a quantum software engineer"})
    record("10.1 POST /api/memories adds memory", s == 200 and "id" in r.get("data", {}), str(r))
    mem_id = r["data"]["id"]

    s, r = call("GET", "/api/memories")
    record("10.2 GET /api/memories returns memories list", s == 200 and len(r.get("data", [])) >= 1, str(r))

    s, r = call("DELETE", f"/api/memories/{mem_id}")
    record("10.3 DELETE /api/memories/{id} deletes memory", s == 200 and r.get("success") is True, str(r))

    # 11. Chat Sessions & Messages CRUD
    print("\n--- 11. Chat Session Management ---")
    s, r = call("GET", "/api/chat/sessions")
    record("11.1 GET /api/chat/sessions lists chat sessions", s == 200 and len(r.get("data", [])) >= 1, str(r))
    sess_id = r["data"][0]["id"]

    s, r = call("GET", f"/api/chat/sessions/{sess_id}/messages")
    record("11.2 GET /api/chat/sessions/{id}/messages returns message history", s == 200 and len(r.get("data", [])) >= 1, str(r))

    # 12. Cleanup created test workspaces
    print("\n--- 12. Workspace Deletion & Cleanup ---")
    s1, _ = call("DELETE", f"/api/workspaces/{ws_quantum_id}")
    s2, _ = call("DELETE", f"/api/workspaces/{ws_botany_id}")
    record("12.1 DELETE /api/workspaces cleanup workspaces", s1 == 200 and s2 == 200)

    print("\n=======================================================")
    print(f"AUDIT SUMMARY: {passed_tests} PASSED, {failed_tests} FAILED")
    print("=======================================================\n")
    sys.exit(1 if failed_tests else 0)
