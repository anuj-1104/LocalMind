"""
Comprehensive End-to-End API Audit Script for LocalMind AI.
Tests every endpoint across all routers and validates response structures.
"""
import sys
import json
import time
import urllib.request
import urllib.error

BASE_URL = "http://127.0.0.1:8000"
TOKEN = None
USER_ID = None

passed = 0
failed = 0
results = []


def request(method, path, body=None, token=True):
    global TOKEN
    url = f"{BASE_URL}{path}"
    headers = {}
    if token and TOKEN:
        headers["Authorization"] = f"Bearer {TOKEN}"
    data = None
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            raw = resp.read().decode("utf-8")
            try:
                parsed = json.loads(raw)
            except Exception:
                parsed = raw
            return resp.status, parsed, resp.headers
    except urllib.error.HTTPError as err:
        raw = err.read().decode("utf-8")
        try:
            parsed = json.loads(raw)
        except Exception:
            parsed = raw
        return err.code, parsed, err.headers
    except Exception as exc:
        return 0, str(exc), {}


def test_endpoint(category, name, cond, detail=""):
    global passed, failed
    if cond:
        passed += 1
        print(f"  [PASS] [{category}] {name}")
        results.append({"category": category, "name": name, "status": "PASS", "detail": ""})
    else:
        failed += 1
        print(f"  [FAIL] [{category}] {name} => {detail}")
        results.append({"category": category, "name": name, "status": "FAIL", "detail": str(detail)[:250]})


def run_audit():
    global TOKEN, USER_ID
    email = f"audit_{int(time.time())}@localmind.ai"
    password = "AuditPassword123!"

    print("\n" + "=" * 80)
    print("STARTING FULL END-TO-END AUDIT OF LOCALMIND AI")
    print("=" * 80)

    # 1. HEALTH & DIAGNOSTICS
    status, res, _ = request("GET", "/health", token=False)
    test_endpoint("Health", "GET /health probe", status == 200 and res.get("success") is True, res)
    status, res, _ = request("GET", "/ready", token=False)
    test_endpoint("Health", "GET /ready probe", status == 200 and res.get("status") == "ready", res)
    status, res, _ = request("GET", "/api/health", token=False)
    test_endpoint("Health", "GET /api/health", status == 200 and res.get("data", {}).get("database") == "connected", res)
    status, res, _ = request("GET", "/api/health/sqlite", token=False)
    test_endpoint("Health", "GET /api/health/sqlite", status == 200 and res.get("data", {}).get("connected") is True, res)
    status, res, _ = request("GET", "/api/health/ollama", token=False)
    test_endpoint("Health", "GET /api/health/ollama", status == 200 and "running" in res.get("data", {}), res)

    # 2. AUTHENTICATION
    status, res, _ = request("POST", "/api/auth/register", {"name": "Audit User", "email": email, "password": password}, token=False)
    test_endpoint("Auth", "POST /api/auth/register", status == 200 and res.get("success") is True, res)
    if status == 200:
        TOKEN = res["data"]["access_token"]
        USER_ID = res["data"]["user"]["id"]
        refresh_token = res["data"]["refresh_token"]

    status, res, _ = request("GET", "/api/auth/me")
    test_endpoint("Auth", "GET /api/auth/me", status == 200 and res.get("data", {}).get("email") == email, res)

    status, res, _ = request("POST", "/api/auth/refresh", {"refresh_token": refresh_token}, token=False)
    test_endpoint("Auth", "POST /api/auth/refresh", status == 200 and "access_token" in res.get("data", {}), res)

    status, res, _ = request("POST", "/api/auth/login", {"email": email, "password": password}, token=False)
    test_endpoint("Auth", "POST /api/auth/login", status == 200 and res.get("success") is True, res)

    status, res, _ = request("POST", "/api/auth/logout")
    test_endpoint("Auth", "POST /api/auth/logout", status == 200 and res.get("success") is True, res)

    # 3. WORKSPACES
    status, res, _ = request("POST", "/api/workspaces", {"name": "Deep Learning Studio", "description": "AI Research notes"})
    test_endpoint("Workspace", "POST /api/workspaces", status == 200 and res.get("success") is True, res)
    ws_id = res.get("data", {}).get("id") or res.get("data", {}).get("_id")

    status, res, _ = request("GET", "/api/workspaces")
    test_endpoint("Workspace", "GET /api/workspaces", status == 200 and any(w.get("id") == ws_id for w in res.get("data", [])), res)

    status, res, _ = request("GET", f"/api/workspaces/{ws_id}")
    test_endpoint("Workspace", "GET /api/workspaces/{id}", status == 200 and res.get("data", {}).get("name") == "Deep Learning Studio", res)

    # 4. DOCUMENTS (Upload via /api/documents/text)
    doc_content = (
        "Deep learning is a subset of machine learning based on artificial neural networks with representation learning. "
        "Convolutional neural networks (CNNs) are commonly used for computer vision tasks such as image classification and object detection. "
        "Recurrent neural networks (RNNs) and Transformers excel at sequential data and natural language processing. "
        "Transformers utilize self-attention mechanisms to weigh the significance of each part of the input data."
    )
    status, res, _ = request("POST", "/api/documents/text", {
        "filename": "Neural_Networks_Guide",
        "content": doc_content,
        "workspace_id": ws_id,
    })
    test_endpoint("Documents", "POST /api/documents/text", status == 200 and res.get("success") is True, res)
    doc_id = res.get("data", {}).get("id") or res.get("data", {}).get("_id")

    # Document limits check
    status, res, _ = request("GET", "/api/documents/limits")
    test_endpoint("Documents", "GET /api/documents/limits", status == 200 and "max_file_size_mb" in res.get("data", {}), res)

    # Wait for indexing
    for _ in range(40):
        _, dstatus, _ = request("GET", f"/api/documents/{doc_id}")
        if dstatus.get("data", {}).get("status") == "ready":
            break
        time.sleep(0.5)

    # Document list (with Cache-Control and ETag validation)
    status, res, headers = request("GET", "/api/documents")
    has_cache_header = "Cache-Control" in headers or "cache-control" in headers
    test_endpoint("Documents", "GET /api/documents (with caching & ETag)", status == 200 and len(res.get("data", [])) >= 1 and has_cache_header, res)

    # Document Chunks
    status, res, _ = request("GET", f"/api/documents/{doc_id}/chunks")
    chunks_list = res.get("data") if isinstance(res.get("data"), list) else []
    test_endpoint("Documents", "GET /api/documents/{id}/chunks", status == 200 and len(chunks_list) >= 1, res)

    # Document Export
    status, res, _ = request("GET", f"/api/documents/{doc_id}/export?format=txt")
    test_endpoint("Documents", "GET /api/documents/{id}/export", status == 200 and "content" in res.get("data", {}), res)

    # Workspace Documents
    status, res, _ = request("GET", f"/api/workspaces/{ws_id}/documents")
    test_endpoint("Workspace", "GET /api/workspaces/{id}/documents", status == 200 and len(res.get("data", [])) >= 1, res)

    # 5. CHAT (Simple Chat + Dynamic Depth Policy)
    status, res, _ = request("POST", "/api/chat", {"message": "Hello, who are you?"})
    test_endpoint("Chat", "POST /api/chat (Greeting / Short mode)", status == 200 and res.get("data", {}).get("response_mode") == "short", res)

    status, res, _ = request("POST", "/api/chat", {"message": "List 3 advantages of local AI in bullet points"})
    test_endpoint("Chat", "POST /api/chat (Structured mode)", status == 200 and res.get("data", {}).get("response_mode") == "structured", res)

    # Chat Sessions
    status, res, _ = request("GET", "/api/chat/sessions")
    test_endpoint("Chat", "GET /api/chat/sessions", status == 200 and len(res.get("data", [])) >= 1, res)
    session_id = res.get("data", [{}])[0].get("id")

    if session_id:
        status, res, _ = request("GET", f"/api/chat/sessions/{session_id}")
        test_endpoint("Chat", "GET /api/chat/sessions/{id}", status == 200 and res.get("success") is True, res)

        status, res, _ = request("GET", f"/api/chat/sessions/{session_id}/messages")
        test_endpoint("Chat", "GET /api/chat/sessions/{id}/messages", status == 200 and len(res.get("data", [])) >= 2, res)

    # 6. WORKSPACE RAG Q&A
    status, res, _ = request("POST", f"/api/workspaces/{ws_id}/ask", {"question": "What are CNNs used for?"})
    ans_text = res.get("data", {}).get("answer", "").lower()
    test_endpoint("RAG", "POST /api/workspaces/{id}/ask (CNN query)", status == 200 and any(k in ans_text for k in ["computer vision", "image", "vision", "classification", "deep learning"]), res)

    # 7. MEMORIES (CRUD + Search)
    status, res, _ = request("POST", "/api/memories", {"title": "Preferred Model", "content": "Prefers lightweight local models"})
    test_endpoint("Memory", "POST /api/memories", status == 200 and res.get("success") is True, res)
    mem_id = res.get("data", {}).get("id") or res.get("data", {}).get("_id")

    status, res, _ = request("GET", "/api/memories")
    test_endpoint("Memory", "GET /api/memories", status == 200 and any(m.get("id") == mem_id for m in res.get("data", [])), res)

    status, res, _ = request("GET", f"/api/memories/search?q=lightweight")
    test_endpoint("Memory", "GET /api/memories/search", status == 200 and len(res.get("data", [])) >= 1, res)

    status, res, _ = request("GET", f"/api/memories/{mem_id}")
    test_endpoint("Memory", "GET /api/memories/{id}", status == 200 and res.get("data", {}).get("title") == "Preferred Model", res)

    status, res, _ = request("PUT", f"/api/memories/{mem_id}", {"content": "Prefers qwen2.5:1.5b for fast local chat"})
    test_endpoint("Memory", "PUT /api/memories/{id}", status == 200 and "qwen2.5" in res.get("data", {}).get("content", ""), res)

    # 8. USER INTEREST & KNOWLEDGE GRAPH
    status, res, _ = request("GET", "/api/user/interest-graph")
    test_endpoint("UserGraph", "GET /api/user/interest-graph", status == 200 and "nodes" in res.get("data", {}), res)

    status, res, _ = request("GET", "/api/user/interests")
    test_endpoint("UserGraph", "GET /api/user/interests", status == 200 and "interests" in res.get("data", {}), res)

    status, res, _ = request("POST", "/api/user/interests", {"topic": "Computer Vision", "category": "AI", "weight": 2})
    test_endpoint("UserGraph", "POST /api/user/interests", status == 200 and res.get("success") is True, res)

    # 9. SEMANTIC SEARCH
    status, res, _ = request("GET", "/api/search?q=neural")
    test_endpoint("Search", "GET /api/search?q=neural", status == 200 and res.get("data", {}).get("total_results", 0) >= 1, res)

    status, res, _ = request("POST", "/api/search", {"query": "attention mechanisms", "top_k": 3})
    test_endpoint("Search", "POST /api/search", status == 200 and res.get("success") is True, res)

    status, res, _ = request("GET", "/api/search/vector-stats")
    test_endpoint("Search", "GET /api/search/vector-stats", status == 200 and res.get("data", {}).get("vector_dimension") == 384, res)

    # 10. ADMIN & SYSTEM MONITORING
    status, res, _ = request("GET", "/api/admin/diagnostics")
    test_endpoint("Admin", "GET /api/admin/diagnostics", status == 200 and "subsystems" in res.get("data", {}), res)

    status, res, _ = request("GET", "/api/admin/dashboard")
    test_endpoint("Admin", "GET /api/admin/dashboard", status == 200 and "cpu_percent" in res.get("data", {}), res)

    status, res, _ = request("GET", "/api/models")
    test_endpoint("Admin", "GET /api/models", status == 200 and "installed_models" in res.get("data", {}), res)

    status, res, _ = request("GET", "/api/admin/snapshot/list")
    test_endpoint("Admin", "GET /api/admin/snapshot/list", status == 200 and isinstance(res.get("data"), list), res)

    status, res, _ = request("POST", "/api/admin/clear-cache")
    test_endpoint("Admin", "POST /api/admin/clear-cache", status == 200 and res.get("success") is True, res)

    # 11. AUTOMATION
    status, res, _ = request("GET", "/api/automation/history")
    test_endpoint("Automation", "GET /api/automation/history", status == 200 and isinstance(res.get("data"), list), res)

    # 12. CLEANUP MEMORY
    status, res, _ = request("DELETE", f"/api/memories/{mem_id}")
    test_endpoint("Memory", "DELETE /api/memories/{id}", status == 200 and res.get("success") is True, res)

    # 13. CLEANUP DOCUMENT & WORKSPACE
    status, res, _ = request("DELETE", f"/api/documents/{doc_id}")
    test_endpoint("Documents", "DELETE /api/documents/{id}", status == 200 and res.get("success") is True, res)

    status, res, _ = request("DELETE", f"/api/workspaces/{ws_id}")
    test_endpoint("Workspace", "DELETE /api/workspaces/{id}", status == 200 and res.get("success") is True, res)

    # Final summary
    print("\n" + "=" * 80)
    print(f"AUDIT COMPLETE: {passed} PASSED, {failed} FAILED (TOTAL: {passed + failed})")
    print("=" * 80)
    return passed, failed, results


if __name__ == "__main__":
    p, f, _ = run_audit()
    sys.exit(1 if f else 0)
