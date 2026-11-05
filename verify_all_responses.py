import requests
import json
import time
import sys

BASE_URL = "http://127.0.0.1:8000"
results = []

def record(test_name, success, latency_ms, details):
    status_str = "PASS" if success else "FAIL"
    results.append({
        "name": test_name,
        "status": status_str,
        "latency_ms": round(latency_ms, 2),
        "details": details
    })
    print(f"[{status_str}] {test_name} ({round(latency_ms, 2)}ms): {details}")

# ── 1. Health & Subsystem Probes ──
print("--- 1. Health & Subsystem Probes ---")
for ep in ["/api/health", "/health", "/ready", "/api/health/ollama", "/api/health/sqlite", "/api/health/mongodb"]:
    t0 = time.time()
    try:
        r = requests.get(f"{BASE_URL}{ep}", timeout=5)
        dt = (time.time() - t0) * 1000
        ok = r.status_code == 200
        record(f"GET {ep}", ok, dt, f"Status {r.status_code}")
    except Exception as e:
        record(f"GET {ep}", False, (time.time() - t0) * 1000, str(e))

# ── 2. Auth Flow ──
print("\n--- 2. Auth Flow ---")
t0 = time.time()
login_res = requests.post(
    f"{BASE_URL}/api/auth/login",
    json={"email": "test_user@localmind.ai", "password": "TestPassword123!"},
    timeout=5
)
dt = (time.time() - t0) * 1000
ok = login_res.status_code == 200 and login_res.json().get("success")
token = login_res.json().get("data", {}).get("access_token")
refresh_token = login_res.json().get("data", {}).get("refresh_token")
record("POST /api/auth/login", ok, dt, f"Token obtained for user test_user@localmind.ai")

headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}

# Test /api/auth/me
t0 = time.time()
me_res = requests.get(f"{BASE_URL}/api/auth/me", headers=headers, timeout=5)
dt = (time.time() - t0) * 1000
record("GET /api/auth/me", me_res.status_code == 200, dt, f"User role: {me_res.json().get('data', {}).get('role')}")

# Test /api/auth/refresh
t0 = time.time()
refresh_res = requests.post(
    f"{BASE_URL}/api/auth/refresh",
    json={"refresh_token": refresh_token},
    timeout=5
)
dt = (time.time() - t0) * 1000
record("POST /api/auth/refresh", refresh_res.status_code == 200, dt, f"Refresh token verified")

# ── 3. Workspaces API ──
print("\n--- 3. Workspaces API ---")
t0 = time.time()
ws_list_res = requests.get(f"{BASE_URL}/api/workspaces", headers=headers, timeout=5)
dt = (time.time() - t0) * 1000
ws_list = ws_list_res.json().get("data", [])
record("GET /api/workspaces", ws_list_res.status_code == 200, dt, f"Found {len(ws_list)} workspaces")

workspace_id = ws_list[0].get("id") or ws_list[0].get("_id") if ws_list else None
if workspace_id:
    t0 = time.time()
    ws_det = requests.get(f"{BASE_URL}/api/workspaces/{workspace_id}", headers=headers, timeout=5)
    dt = (time.time() - t0) * 1000
    record(f"GET /api/workspaces/{workspace_id}", ws_det.status_code == 200, dt, f"Status: {ws_det.json().get('data', {}).get('status')}")

# ── 4. Documents API ──
print("\n--- 4. Documents API ---")
t0 = time.time()
doc_list_res = requests.get(f"{BASE_URL}/api/documents", headers=headers, timeout=5)
dt = (time.time() - t0) * 1000
doc_list = doc_list_res.json().get("data", [])
record("GET /api/documents", doc_list_res.status_code == 200, dt, f"Found {len(doc_list)} documents")

doc_id = doc_list[0].get("id") or doc_list[0].get("_id") if doc_list else None
if doc_id:
    t0 = time.time()
    doc_det = requests.get(f"{BASE_URL}/api/documents/{doc_id}", headers=headers, timeout=5)
    dt = (time.time() - t0) * 1000
    record(f"GET /api/documents/{doc_id}", doc_det.status_code == 200, dt, f"Filename: {doc_det.json().get('data', {}).get('original_filename')}")

# ── 5. AI Chat & SSE Streaming ──
print("\n--- 5. AI Chat & SSE Streaming ---")
t0 = time.time()
sync_chat = requests.post(
    f"{BASE_URL}/api/chat/message",
    headers=headers,
    json={"message": "Respond with the word PASS.", "stream": False},
    timeout=30
)
dt = (time.time() - t0) * 1000
sync_ans = sync_chat.json().get("data", {}).get("answer", "").strip()
record("POST /api/chat/message (sync)", sync_chat.status_code == 200, dt, f"Answer: {sync_ans[:60]}")

# Real-time SSE streaming
t0 = time.time()
stream_res = requests.post(
    f"{BASE_URL}/api/chat/message",
    headers=headers,
    json={"message": "Say 1 2 3.", "stream": True},
    stream=True,
    timeout=30
)
tokens = []
first_token_dt = None
for line in stream_res.iter_lines():
    if line:
        decoded = line.decode('utf-8')
        if decoded.startswith("data: "):
            payload = decoded[6:]
            if payload == "[DONE]":
                break
            try:
                j = json.loads(payload)
                tok = j.get("token") or j.get("chunk") or j.get("answer") or ""
                if tok and first_token_dt is None:
                    first_token_dt = (time.time() - t0) * 1000
                tokens.append(tok)
            except Exception:
                tokens.append(payload)
dt = (time.time() - t0) * 1000
record("POST /api/chat/message (SSE stream)", stream_res.status_code == 200 and len(tokens) > 0, dt, f"TTFT: {round(first_token_dt or 0, 1)}ms, {len(tokens)} chunks")

# Chat Sessions & History
t0 = time.time()
sess_res = requests.get(f"{BASE_URL}/api/chat/sessions", headers=headers, timeout=5)
dt = (time.time() - t0) * 1000
sessions = sess_res.json().get("data", [])
record("GET /api/chat/sessions", sess_res.status_code == 200, dt, f"{len(sessions)} active sessions")

if sessions:
    s_id = sessions[0].get("id") or sessions[0].get("_id") or sessions[0].get("session_id")
    t0 = time.time()
    hist_res = requests.get(f"{BASE_URL}/api/chat/history/{s_id}", headers=headers, timeout=5)
    dt = (time.time() - t0) * 1000
    record(f"GET /api/chat/history/{s_id}", hist_res.status_code == 200, dt, f"{len(hist_res.json().get('data', []))} messages in history")

# ── 6. Search & Vector Engine ──
print("\n--- 6. Search & Vector Engine ---")
t0 = time.time()
search_res = requests.post(
    f"{BASE_URL}/api/search",
    headers=headers,
    json={"query": "sovereign", "limit": 3},
    timeout=10
)
dt = (time.time() - t0) * 1000
record("POST /api/search", search_res.status_code == 200, dt, f"Results count: {search_res.json().get('data', {}).get('total_results')}")

t0 = time.time()
v_stats_res = requests.get(f"{BASE_URL}/api/search/vector-stats", headers=headers, timeout=5)
dt = (time.time() - t0) * 1000
record("GET /api/search/vector-stats", v_stats_res.status_code == 200, dt, f"Status: {v_stats_res.status_code}")

# ── 7. Admin & Model Management ──
print("\n--- 7. Admin & Model Management ---")
t0 = time.time()
diag_res = requests.get(f"{BASE_URL}/api/admin/diagnostics", headers=headers, timeout=10)
dt = (time.time() - t0) * 1000
overall_status = diag_res.json().get("data", {}).get("overall_status")
record("GET /api/admin/diagnostics", diag_res.status_code == 200 and overall_status == "healthy", dt, f"Overall status: {overall_status}")

t0 = time.time()
snap_res = requests.get(f"{BASE_URL}/api/admin/snapshot/list", headers=headers, timeout=5)
dt = (time.time() - t0) * 1000
record("GET /api/admin/snapshot/list", snap_res.status_code == 200, dt, f"{len(snap_res.json().get('data', []))} snapshots backed up")

t0 = time.time()
models_res = requests.get(f"{BASE_URL}/api/models", headers=headers, timeout=5)
dt = (time.time() - t0) * 1000
active_model = models_res.json().get("data", {}).get("active_model")
record("GET /api/models", models_res.status_code == 200, dt, f"Active neural model: {active_model}")

# ── 8. Mobile & Voice API ──
print("\n--- 8. Mobile & Voice API ---")
t0 = time.time()
try:
    notes_sync_res = requests.post(
        f"{BASE_URL}/api/mobile/notes/sync",
        headers=headers,
        json={"transcription": "Met with team to review local neural architecture."},
        timeout=60
    )
    dt = (time.time() - t0) * 1000
    summary_text = notes_sync_res.json().get('data', {}).get('ai_summary', '')
    record("POST /api/mobile/notes/sync", notes_sync_res.status_code == 200, dt, f"Summary: {summary_text[:50]}...")
except Exception as e:
    dt = (time.time() - t0) * 1000
    record("POST /api/mobile/notes/sync", False, dt, f"Error: {e}")

# ── Summary ──
print("\n==========================================")
total_tests = len(results)
passed_tests = sum(1 for r in results if r["status"] == "PASS")
failed_tests = total_tests - passed_tests
print(f"TOTAL END-TO-END TESTS: {total_tests}")
print(f"PASSED: {passed_tests}")
print(f"FAILED: {failed_tests}")
print(f"SUCCESS RATE: {round((passed_tests / total_tests) * 100, 1)}%")
print("==========================================")

with open(r"D:\Project_MCA_SEM3\end_to_end_results.json", "w") as f:
    json.dump(results, f, indent=2)
