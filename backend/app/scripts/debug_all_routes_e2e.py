import os
import sys
import json
import logging
from bson import ObjectId

# Configure environment and logging
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ["APP_ENV"] = "test"
logging.basicConfig(level=logging.ERROR)
sys.stdout.reconfigure(encoding="utf-8")

from fastapi.testclient import TestClient
from main import app
from database import get_db

client = TestClient(app)

def test_routes():
    print("======================================================================")
    print("STARTING END-TO-END DEBUG & AUDIT OF ALL FASTAPI ROUTE RESPONSES")
    print("======================================================================\n")

    report = {
        "passed": [],
        "failed": [],
        "inconsistencies": [],
        "suggestions": []
    }

    # 1. AUTH & SETUP
    print("--- 1. Testing Auth Routes ---")
    # Health probe
    r = client.get("/health")
    assert r.status_code == 200, f"/health failed: {r.text}"
    report["passed"].append("GET /health")

    r = client.get("/api/health")
    assert r.status_code == 200, f"/api/health failed: {r.text}"
    report["passed"].append("GET /api/health")

    # Login test
    login_res = client.post("/api/auth/login", json={"email": "anuj@gmail.com", "password": "11111111"})
    if login_res.status_code != 200:
        print(f"Login failed: {login_res.status_code} {login_res.text}")
        report["failed"].append("POST /api/auth/login")
        return
    token = login_res.json()["data"]["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    report["passed"].append("POST /api/auth/login")

    # Auth Me
    r = client.get("/api/auth/me", headers=headers)
    assert r.status_code == 200, f"/api/auth/me failed: {r.text}"
    report["passed"].append("GET /api/auth/me")

    # Auth Refresh
    refresh_token = login_res.json()["data"]["refresh_token"]
    r = client.post("/api/auth/refresh", json={"refresh_token": refresh_token})
    if r.status_code == 200:
        report["passed"].append("POST /api/auth/refresh")
        # Update token to new rotated token
        token = r.json()["data"]["access_token"]
        headers = {"Authorization": f"Bearer {token}"}
    else:
        report["failed"].append(f"POST /api/auth/refresh: {r.text}")

    # 2. WORKSPACE ROUTES
    print("--- 2. Testing Workspace Routes ---")
    r = client.get("/api/workspaces", headers=headers)
    assert r.status_code == 200
    workspaces = r.json().get("data", [])
    report["passed"].append("GET /api/workspaces")

    test_ws_id = None
    if workspaces:
        test_ws_id = workspaces[0].get("id") or workspaces[0].get("_id")
        r = client.get(f"/api/workspaces/{test_ws_id}", headers=headers)
        assert r.status_code == 200
        report["passed"].append(f"GET /api/workspaces/{test_ws_id}")

        r = client.get(f"/api/workspaces/{test_ws_id}/documents", headers=headers)
        assert r.status_code == 200
        report["passed"].append(f"GET /api/workspaces/{test_ws_id}/documents")

        r = client.get(f"/api/workspaces/{test_ws_id}/offline-index", headers=headers)
        assert r.status_code in (200, 404)
        report["passed"].append(f"GET /api/workspaces/{test_ws_id}/offline-index")

    # Workspace creation & deletion
    create_ws = client.post("/api/workspaces", json={"name": "Temp Debug Workspace", "description": "Auto debug"}, headers=headers)
    if create_ws.status_code == 200 or create_ws.status_code == 201:
        temp_ws_id = create_ws.json().get("data", {}).get("id") or create_ws.json().get("data", {}).get("_id")
        report["passed"].append("POST /api/workspaces")
        # Update workspace
        up_ws = client.put(f"/api/workspaces/{temp_ws_id}", json={"name": "Updated Temp Workspace"}, headers=headers)
        if up_ws.status_code == 200:
            report["passed"].append("PUT /api/workspaces/{id}")
        else:
            report["failed"].append(f"PUT /api/workspaces: {up_ws.status_code}")
        # Delete workspace
        del_ws = client.delete(f"/api/workspaces/{temp_ws_id}", headers=headers)
        if del_ws.status_code == 200:
            report["passed"].append("DELETE /api/workspaces/{id}")
        else:
            report["failed"].append(f"DELETE /api/workspaces: {del_ws.status_code}")

    # 3. DOCUMENT ROUTES
    print("--- 3. Testing Document Routes ---")
    r = client.get("/api/documents", headers=headers)
    assert r.status_code == 200
    docs = r.json().get("data", [])
    report["passed"].append("GET /api/documents")

    r = client.get("/api/documents/limits")
    assert r.status_code == 200
    report["passed"].append("GET /api/documents/limits")

    if docs:
        test_doc_id = docs[0].get("id") or docs[0].get("_id")
        r = client.get(f"/api/documents/{test_doc_id}", headers=headers)
        assert r.status_code == 200
        report["passed"].append(f"GET /api/documents/{test_doc_id}")

        r = client.get(f"/api/documents/{test_doc_id}/status", headers=headers)
        assert r.status_code == 200
        report["passed"].append(f"GET /api/documents/{test_doc_id}/status")

        r = client.get(f"/api/documents/{test_doc_id}/chunks", headers=headers)
        assert r.status_code == 200
        report["passed"].append(f"GET /api/documents/{test_doc_id}/chunks")

        r = client.get(f"/api/documents/{test_doc_id}/export", headers=headers)
        if r.status_code in (200, 404):
            report["passed"].append(f"GET /api/documents/{test_doc_id}/export")
        else:
            report["failed"].append(f"GET /api/documents/{test_doc_id}/export ({r.status_code})")

    # 4. CHAT & SESSIONS
    print("--- 4. Testing Chat & Sessions Routes ---")
    r = client.get("/api/chat/sessions", headers=headers)
    assert r.status_code == 200
    sessions = r.json().get("data", [])
    report["passed"].append("GET /api/chat/sessions")

    # Create chat session
    new_sess = client.post("/api/chat/sessions", json={"title": "Debug Session"}, headers=headers)
    if new_sess.status_code == 200 or new_sess.status_code == 201:
        s_id = new_sess.json().get("data", {}).get("id") or new_sess.json().get("data", {}).get("_id")
        report["passed"].append("POST /api/chat/sessions")

        # Chat message in session
        chat_msg = client.post("/api/chat", json={"message": "Hello AI", "session_id": str(s_id)}, headers=headers)
        if chat_msg.status_code == 200:
            report["passed"].append("POST /api/chat")
        else:
            report["failed"].append(f"POST /api/chat: {chat_msg.status_code}")

        # Chat history
        r_hist = client.get("/api/chat/history", params={"session_id": str(s_id)}, headers=headers)
        if r_hist.status_code == 200:
            report["passed"].append("GET /api/chat/history")
        else:
            report["failed"].append(f"GET /api/chat/history: {r_hist.status_code}")

        # Update session title
        up_title = client.put(f"/api/chat/sessions/{s_id}/title", json={"title": "Renamed Session"}, headers=headers)
        if up_title.status_code == 200:
            report["passed"].append("PUT /api/chat/sessions/{id}/title")
        else:
            report["failed"].append(f"PUT /api/chat/sessions title: {up_title.status_code}")

        # Delete session
        del_sess = client.delete(f"/api/chat/sessions/{s_id}", headers=headers)
        if del_sess.status_code == 200:
            report["passed"].append("DELETE /api/chat/sessions/{id}")
        else:
            report["failed"].append(f"DELETE /api/chat/sessions: {del_sess.status_code}")

    # 5. MEMORY ROUTES
    print("--- 5. Testing Memory Routes ---")
    r = client.get("/api/memories", headers=headers)
    if r.status_code == 200:
        report["passed"].append("GET /api/memories")
    else:
        report["failed"].append(f"GET /api/memories: {r.status_code}")

    create_mem = client.post("/api/memories", json={"title": "Test Pref", "content": "Prefers concise code", "category": "preference"}, headers=headers)
    if create_mem.status_code in (200, 201):
        mem_id = create_mem.json().get("data", {}).get("id") or create_mem.json().get("data", {}).get("_id")
        report["passed"].append("POST /api/memories")
        # Search memory
        search_mem = client.get("/api/memories/search", params={"q": "concise"}, headers=headers)
        if search_mem.status_code == 200:
            report["passed"].append("GET /api/memories/search")
        else:
            report["failed"].append(f"GET /api/memories/search: {search_mem.status_code}")
        # Delete memory
        del_mem = client.delete(f"/api/memories/{mem_id}", headers=headers)
        if del_mem.status_code == 200:
            report["passed"].append("DELETE /api/memories/{id}")

    # 6. SEARCH & VECTOR STATS
    print("--- 6. Testing Search Routes ---")
    r = client.get("/api/search/vector-stats", headers=headers)
    if r.status_code == 200:
        report["passed"].append("GET /api/search/vector-stats")
    else:
        report["failed"].append(f"GET /api/search/vector-stats: {r.status_code}")

    r = client.post("/api/search", json={"query": "algorithms"}, headers=headers)
    if r.status_code == 200:
        report["passed"].append("POST /api/search")
    else:
        report["failed"].append(f"POST /api/search: {r.status_code}")

    # 7. USER INTEREST GRAPH
    print("--- 7. Testing User Graph Routes ---")
    r = client.get("/api/user/graph", headers=headers)
    if r.status_code == 200:
        report["passed"].append("GET /api/user/graph")
    else:
        report["failed"].append(f"GET /api/user/graph: {r.status_code}")

    r = client.get("/api/user/interests", headers=headers)
    if r.status_code == 200:
        report["passed"].append("GET /api/user/interests")
    else:
        report["failed"].append(f"GET /api/user/interests: {r.status_code}")

    # 8. MODELS & ADMIN
    print("--- 8. Testing Models & Admin Routes ---")
    # Non-admin or unauthenticated should be rejected
    r_unauth = client.get("/api/models")
    assert r_unauth.status_code == 401
    report["passed"].append("GET /api/models (Unauthenticated rejected: 401)")

    r_user = client.get("/api/models", headers=headers)
    assert r_user.status_code == 403
    report["passed"].append("GET /api/models (Non-admin rejected: 403)")

    # Admin access test
    from core.security import create_access_token
    db = get_db()
    admin_user = db.users.find_one({"$or": [{"role": "admin"}, {"is_admin": True}]})
    if not admin_user:
        admin_user = db.users.find_one({})
        if admin_user:
            db.users.update_one({"_id": admin_user["_id"]}, {"$set": {"is_admin": True, "role": "admin"}})
    if admin_user:
        admin_token = create_access_token({"sub": str(admin_user["_id"])})
        r_admin = client.get("/api/models", headers={"Authorization": f"Bearer {admin_token}"})
        if r_admin.status_code == 200:
            report["passed"].append("GET /api/models (Admin authorized: 200)")
        else:
            report["failed"].append(f"GET /api/models admin: {r_admin.status_code}")

    print("\n======================================================================")
    print(f"RESULTS: {len(report['passed'])} PASSED | {len(report['failed'])} FAILED")
    print("======================================================================")
    for p in report["passed"]:
        print(f"  [OK] {p}")
    for f in report["failed"]:
        print(f"  [FAIL] {f}")

if __name__ == "__main__":
    test_routes()
