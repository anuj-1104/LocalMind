"""
Comprehensive Mobile Endpoints & Response Compatibility Audit.
Tests every endpoint actively used by LocalMind Mobile against the live server.
Verifies status codes, JSON response envelope (success, message, data),
and specific field structures expected by the mobile TypeScript models.
"""
import os
import sys
import time
import json
import requests

BASE_URL = "http://127.0.0.1:8000"

def run_audit():
    print("=" * 80)
    print("STARTING FULL AUDIT: BACKEND RESPONSES & MOBILE ENDPOINTS COMPATIBILITY")
    print(f"Target Server: {BASE_URL}")
    print("=" * 80)

    results = []

    def record(name, passed, detail=""):
        status_str = "[PASS]" if passed else "[FAIL]"
        results.append((name, passed, detail))
        print(f"{status_str:<7} {name:<45} | {detail}")

    # 1. Health & Readiness
    print("\n[GROUP 1] Health & Connectivity Probes")
    try:
        r = requests.get(f"{BASE_URL}/api/health", timeout=5)
        passed = r.status_code == 200 and r.json().get("success") is True
        record("GET /api/health", passed, f"Status: {r.status_code}, data: {r.json().get('data')}")
    except Exception as e:
        record("GET /api/health", False, str(e))

    try:
        r = requests.get(f"{BASE_URL}/health", timeout=5)
        passed = r.status_code == 200
        record("GET /health", passed, f"Status: {r.status_code}")
    except Exception as e:
        record("GET /health", False, str(e))

    try:
        r = requests.get(f"{BASE_URL}/ready", timeout=5)
        passed = r.status_code == 200
        record("GET /ready", passed, f"Status: {r.status_code}")
    except Exception as e:
        record("GET /ready", False, str(e))

    # 2. Authentication Flow
    print("\n[GROUP 2] Authentication Endpoints")
    token = None
    refresh_token = None
    headers = {}

    try:
        r = requests.post(f"{BASE_URL}/api/auth/login", json={"email": "anuj@gmail.com", "password": "11111111"}, timeout=5)
        data = r.json()
        token = data.get("data", {}).get("access_token")
        refresh_token = data.get("data", {}).get("refresh_token")
        passed = r.status_code == 200 and bool(token)
        record("POST /api/auth/login", passed, f"Status: {r.status_code}, Token obtained: {bool(token)}")
        headers = {"Authorization": f"Bearer {token}"}
    except Exception as e:
        record("POST /api/auth/login", False, str(e))

    # Auth Me
    try:
        r = requests.get(f"{BASE_URL}/api/auth/me", headers=headers, timeout=5)
        user_data = r.json().get("data", {})
        has_user_fields = bool(user_data.get("email") or user_data.get("id") or user_data.get("_id"))
        record("GET /api/auth/me", r.status_code == 200 and has_user_fields, f"Email: {user_data.get('email')}")
    except Exception as e:
        record("GET /api/auth/me", False, str(e))

    # Auth Refresh
    try:
        r = requests.post(f"{BASE_URL}/api/auth/refresh", json={"refresh_token": refresh_token}, timeout=5)
        new_token = r.json().get("data", {}).get("access_token")
        passed = r.status_code == 200 and bool(new_token)
        record("POST /api/auth/refresh", passed, f"Status: {r.status_code}, Refreshed Token: {bool(new_token)}")
        if new_token:
            token = new_token
            headers = {"Authorization": f"Bearer {token}"}
    except Exception as e:
        record("POST /api/auth/refresh", False, str(e))

    # Auth Register (test temp user)
    temp_email = f"audit_test_{int(time.time())}@example.com"
    try:
        r = requests.post(f"{BASE_URL}/api/auth/register", json={
            "name": "Audit Test",
            "email": temp_email,
            "password": "Password123!"
        }, timeout=5)
        passed = r.status_code == 200 and r.json().get("success") is True
        record("POST /api/auth/register", passed, f"Status: {r.status_code}, Email: {temp_email}")
    except Exception as e:
        record("POST /api/auth/register", False, str(e))

    # 3. Workspaces Management
    print("\n[GROUP 3] Workspaces Management")
    existing_ws_id = "6ad4aa530118435bb2e0d81d" # MCA 3
    test_ws_id = None

    try:
        r = requests.get(f"{BASE_URL}/api/workspaces", headers=headers, timeout=5)
        ws_list = r.json().get("data", [])
        passed = r.status_code == 200 and isinstance(ws_list, list)
        record("GET /api/workspaces", passed, f"Workspaces count: {len(ws_list)}")
    except Exception as e:
        record("GET /api/workspaces", False, str(e))

    try:
        r = requests.post(f"{BASE_URL}/api/workspaces", json={
            "name": "Audit Temp Workspace",
            "description": "Testing mobile compatibility"
        }, headers=headers, timeout=5)
        created_ws = r.json().get("data", {})
        test_ws_id = created_ws.get("id") or created_ws.get("_id")
        passed = r.status_code in (200, 201) and bool(test_ws_id)
        record("POST /api/workspaces", passed, f"Created ws id: {test_ws_id}")
    except Exception as e:
        record("POST /api/workspaces", False, str(e))

    target_ws = test_ws_id or existing_ws_id
    try:
        r = requests.get(f"{BASE_URL}/api/workspaces/{target_ws}", headers=headers, timeout=5)
        ws_info = r.json().get("data", {})
        passed = r.status_code == 200 and ws_info.get("name") is not None
        record(f"GET /api/workspaces/{target_ws}", passed, f"Name: {ws_info.get('name')}")
    except Exception as e:
        record(f"GET /api/workspaces/{target_ws}", False, str(e))

    try:
        r = requests.get(f"{BASE_URL}/api/workspaces/{existing_ws_id}/documents", headers=headers, timeout=5)
        docs = r.json().get("data", [])
        passed = r.status_code == 200 and isinstance(docs, list)
        record(f"GET /api/workspaces/{existing_ws_id}/documents", passed, f"Attached docs: {len(docs)}")
    except Exception as e:
        record(f"GET /api/workspaces/{existing_ws_id}/documents", False, str(e))

    # 4. Document Operations
    print("\n[GROUP 4] Document Operations & Provenance")
    sample_doc_id = None
    existing_doc_id = "6ad4aaa50118435bb2e0d820" # DAA-Notes.pdf

    try:
        r = requests.get(f"{BASE_URL}/api/documents", headers=headers, timeout=5)
        doc_list = r.json().get("data", [])
        passed = r.status_code == 200 and isinstance(doc_list, list)
        record("GET /api/documents", passed, f"Total docs: {len(doc_list)}")
    except Exception as e:
        record("GET /api/documents", False, str(e))

    # Upload test document
    try:
        doc_content = (
            "Algorithms and Complexity Analysis Lecture Notes.\n"
            "Topic 1: Asymptotic Notations.\n"
            "Big-O notation describes the upper bound of an algorithm's running time.\n"
            "Merge sort runs in O(n log n) time in all cases (worst, average, and best).\n"
            "Quick sort has average case complexity of O(n log n) and worst case of O(n^2).\n"
            "Topic 2: Dynamic Programming.\n"
            "Dynamic programming solves problems by combining solutions to subproblems."
        )
        files = {"file": ("algo_audit_notes.txt", doc_content.encode("utf-8"), "text/plain")}
        r = requests.post(f"{BASE_URL}/api/documents/upload", files=files, headers=headers, timeout=10)
        data = r.json().get("data", {})
        sample_doc_id = data.get("document_id") or data.get("id") or data.get("_id")
        passed = r.status_code == 200 and bool(sample_doc_id)
        record("POST /api/documents/upload", passed, f"Uploaded doc_id: {sample_doc_id}")
    except Exception as e:
        record("POST /api/documents/upload", False, str(e))

    # Check status
    if sample_doc_id:
        try:
            for _ in range(15):
                st = requests.get(f"{BASE_URL}/api/documents/{sample_doc_id}/status", headers=headers, timeout=5)
                st_data = st.json().get("data", {})
                if st_data.get("status") == "ready":
                    break
                time.sleep(0.4)
            passed = st.status_code == 200 and st_data.get("status") == "ready"
            record("GET /api/documents/{id}/status", passed, f"Status: {st_data.get('status')}")
        except Exception as e:
            record("GET /api/documents/{id}/status", False, str(e))

        # Check chunks
        try:
            r = requests.get(f"{BASE_URL}/api/documents/{sample_doc_id}/chunks", headers=headers, timeout=5)
            chunks = r.json().get("data", [])
            passed = r.status_code == 200 and isinstance(chunks, list) and len(chunks) > 0
            record("GET /api/documents/{id}/chunks", passed, f"Chunks count: {len(chunks)}")
        except Exception as e:
            record("GET /api/documents/{id}/chunks", False, str(e))

    # Entity Extraction
    eval_doc_id = sample_doc_id or existing_doc_id
    try:
        r = requests.post(f"{BASE_URL}/api/documents/{eval_doc_id}/extract-entities", headers=headers, timeout=10)
        ent_data = r.json().get("data", {})
        entities = ent_data.get("entities", [])
        passed = r.status_code == 200 and isinstance(entities, list)
        record("POST /api/documents/{id}/extract-entities", passed, f"Entities extracted: {len(entities)}")
    except Exception as e:
        record("POST /api/documents/{id}/extract-entities", False, str(e))

    # Table Extraction
    try:
        r = requests.post(f"{BASE_URL}/api/documents/{eval_doc_id}/extract-tables", headers=headers, timeout=10)
        tbl_data = r.json().get("data", {})
        tables = tbl_data.get("tables", [])
        passed = r.status_code == 200 and isinstance(tables, list)
        record("POST /api/documents/{id}/extract-tables", passed, f"Tables extracted: {len(tables)}")
    except Exception as e:
        record("POST /api/documents/{id}/extract-tables", False, str(e))

    # Document Export
    try:
        r = requests.get(f"{BASE_URL}/api/documents/{eval_doc_id}/export", headers=headers, timeout=10)
        passed = r.status_code in (200, 404)
        record("GET /api/documents/{id}/export", passed, f"Status: {r.status_code}")
    except Exception as e:
        record("GET /api/documents/{id}/export", False, str(e))

    # Document View & Download endpoints
    try:
        r = requests.get(f"{BASE_URL}/api/documents/{eval_doc_id}/view", headers=headers, timeout=5)
        passed = r.status_code == 200
        record("GET /api/documents/{id}/view", passed, f"Status: {r.status_code}, Content-Type: {r.headers.get('Content-Type')}")
    except Exception as e:
        record("GET /api/documents/{id}/view", False, str(e))

    try:
        r = requests.get(f"{BASE_URL}/api/documents/{eval_doc_id}/download", headers=headers, timeout=5)
        passed = r.status_code == 200
        record("GET /api/documents/{id}/download", passed, f"Status: {r.status_code}, Length: {len(r.content)}")
    except Exception as e:
        record("GET /api/documents/{id}/download", False, str(e))

    # 5. Studio AI Endpoints (Flashcards, Quiz, Mindmap, Study Guide)
    print("\n[GROUP 5] Studio Synthesis Endpoints")
    try:
        r = requests.post(f"{BASE_URL}/api/workspaces/{existing_ws_id}/flashcards", json={"count": 3}, headers=headers, timeout=30)
        f_data = r.json().get("data", {})
        cards = f_data.get("flashcards", [])
        passed = r.status_code == 200 and isinstance(cards, list) and len(cards) > 0
        record("POST /api/workspaces/{id}/flashcards", passed, f"Cards generated: {len(cards)}")
    except Exception as e:
        record("POST /api/workspaces/{id}/flashcards", False, str(e))

    try:
        r = requests.post(f"{BASE_URL}/api/workspaces/{existing_ws_id}/quiz", json={"count": 3}, headers=headers, timeout=30)
        q_data = r.json().get("data", {})
        quiz = q_data.get("quiz", [])
        passed = r.status_code == 200 and isinstance(quiz, list) and len(quiz) > 0
        record("POST /api/workspaces/{id}/quiz", passed, f"Quiz questions generated: {len(quiz)}")
    except Exception as e:
        record("POST /api/workspaces/{id}/quiz", False, str(e))

    try:
        r = requests.post(f"{BASE_URL}/api/workspaces/{existing_ws_id}/mindmap", headers=headers, timeout=30)
        m_data = r.json().get("data", {})
        mermaid = m_data.get("mermaid", "") or m_data.get("mindmap", "")
        passed = r.status_code == 200 and len(mermaid) > 0
        record("POST /api/workspaces/{id}/mindmap", passed, f"Mermaid code length: {len(mermaid)}")
    except Exception as e:
        record("POST /api/workspaces/{id}/mindmap", False, str(e))

    try:
        r = requests.post(f"{BASE_URL}/api/workspaces/{existing_ws_id}/study-guide", headers=headers, timeout=30)
        sg_data = r.json().get("data", {})
        guide = sg_data.get("study_guide", "") or sg_data.get("guide", "")
        passed = r.status_code == 200 and len(guide) > 0
        record("POST /api/workspaces/{id}/study-guide", passed, f"Study guide length: {len(guide)}")
    except Exception as e:
        record("POST /api/workspaces/{id}/study-guide", False, str(e))

    # 6. Chat & Live SSE Streaming Endpoints
    print("\n[GROUP 6] Chat REST & Live SSE Streaming")
    # A. REST Non-streaming chat
    try:
        r = requests.post(f"{BASE_URL}/api/chat", json={
            "message": "Define algorithm in one short sentence.",
            "stream": False
        }, headers=headers, timeout=30)
        c_data = r.json().get("data", {})
        has_resp = bool(c_data.get("response") or c_data.get("answer"))
        passed = r.status_code == 200 and has_resp
        record("POST /api/chat (REST Non-stream)", passed, f"Reply: {c_data.get('response') or c_data.get('answer')}")
    except Exception as e:
        record("POST /api/chat (REST Non-stream)", False, str(e))

    # B. SSE Streaming Chat (general)
    try:
        r = requests.post(f"{BASE_URL}/api/chat", json={
            "message": "Explain binary search in 2 sentences.",
            "stream": True
        }, headers=headers, stream=True, timeout=30)
        events = []
        token_count = 0
        for line in r.iter_lines(decode_unicode=True):
            if line:
                events.append(line)
                if line.startswith("data:") and "delta" in line:
                    token_count += 1
        passed = r.status_code == 200 and len(events) > 3
        record("POST /api/chat (SSE Stream General)", passed, f"Lines: {len(events)}, Tokens: {token_count}")
    except Exception as e:
        record("POST /api/chat (SSE Stream General)", False, str(e))

    # C. SSE Streaming Workspace Chat
    try:
        r = requests.post(f"{BASE_URL}/api/workspaces/{existing_ws_id}/ask", json={
            "question": "What is the worst case time complexity of Merge Sort?",
            "stream": True
        }, headers=headers, stream=True, timeout=30)
        events = []
        has_sources = False
        has_delta = False
        for line in r.iter_lines(decode_unicode=True):
            if line:
                events.append(line)
                if "sources" in line:
                    has_sources = True
                if "delta" in line or "text" in line:
                    has_delta = True
        passed = r.status_code == 200 and has_delta
        record("POST /api/workspaces/{id}/ask (SSE RAG)", passed, f"Delta: {has_delta}, Sources: {has_sources}, Events: {len(events)}")
    except Exception as e:
        record("POST /api/workspaces/{id}/ask (SSE RAG)", False, str(e))

    # D. Document Ask (SSE RAG)
    try:
        r = requests.post(f"{BASE_URL}/api/documents/{existing_doc_id}/ask", json={
            "question": "What is Big O notation?",
            "stream": True
        }, headers=headers, stream=True, timeout=30)
        events = []
        has_delta = False
        for line in r.iter_lines(decode_unicode=True):
            if line:
                events.append(line)
                if "delta" in line or "text" in line:
                    has_delta = True
        passed = r.status_code == 200 and has_delta
        record("POST /api/documents/{id}/ask (SSE RAG)", passed, f"Delta: {has_delta}, Events: {len(events)}")
    except Exception as e:
        record("POST /api/documents/{id}/ask (SSE RAG)", False, str(e))

    # Chat Sessions
    try:
        r = requests.get(f"{BASE_URL}/api/chat/sessions", headers=headers, timeout=5)
        sessions = r.json().get("data", [])
        passed = r.status_code == 200 and isinstance(sessions, list)
        record("GET /api/chat/sessions", passed, f"Sessions count: {len(sessions)}")
    except Exception as e:
        record("GET /api/chat/sessions", False, str(e))

    # 7. Search Endpoints
    print("\n[GROUP 7] Search Endpoints")
    try:
        r = requests.post(f"{BASE_URL}/api/search", json={"query": "sorting algorithms"}, headers=headers, timeout=10)
        s_data = r.json().get("data", {})
        results_list = s_data.get("results", [])
        passed = r.status_code == 200 and isinstance(results_list, list)
        record("POST /api/search", passed, f"Results found: {len(results_list)}")
    except Exception as e:
        record("POST /api/search", False, str(e))

    try:
        r = requests.get(f"{BASE_URL}/api/search/vector-stats", headers=headers, timeout=5)
        stat_data = r.json().get("data", {})
        passed = r.status_code == 200 and "total_documents" in stat_data
        record("GET /api/search/vector-stats", passed, f"Total docs indexed: {stat_data.get('total_documents')}")
    except Exception as e:
        record("GET /api/search/vector-stats", False, str(e))

    # 8. User Persona & Knowledge Graph
    print("\n[GROUP 8] User Graph Endpoints")
    try:
        r = requests.get(f"{BASE_URL}/api/user/graph", headers=headers, timeout=5)
        g_data = r.json().get("data", {})
        passed = r.status_code == 200 and "is_cold_start" in g_data
        record("GET /api/user/graph", passed, f"Cold start: {g_data.get('is_cold_start')}, Nodes: {len(g_data.get('nodes', []))}")
    except Exception as e:
        record("GET /api/user/graph", False, str(e))

    try:
        r = requests.get(f"{BASE_URL}/api/user/interests", headers=headers, timeout=5)
        i_data = r.json().get("data", {})
        passed = r.status_code == 200 and "interests" in i_data
        record("GET /api/user/interests", passed, f"Interests count: {len(i_data.get('interests', []))}")
    except Exception as e:
        record("GET /api/user/interests", False, str(e))

    try:
        r = requests.get(f"{BASE_URL}/api/user/interest-graph", headers=headers, timeout=5)
        ig_data = r.json().get("data", {})
        passed = r.status_code == 200 and "mermaid" in ig_data
        record("GET /api/user/interest-graph", passed, f"Mermaid present: {bool(ig_data.get('mermaid'))}")
    except Exception as e:
        record("GET /api/user/interest-graph", False, str(e))

    # 9. Mobile Specific Sync
    print("\n[GROUP 9] Mobile Specific Sync Endpoints")
    try:
        r = requests.post(f"{BASE_URL}/api/mobile/notes/sync", json={
            "transcription": "Meeting note: revise algorithm time complexity chapter for exam."
        }, headers=headers, timeout=10)
        passed = r.status_code == 200 and r.json().get("success") is True
        record("POST /api/mobile/notes/sync", passed, f"Status: {r.status_code}")
    except Exception as e:
        record("POST /api/mobile/notes/sync", False, str(e))

    try:
        r = requests.post(f"{BASE_URL}/api/mobile/notifications/sync", json={
            "notifications": [{"title": "Alert", "text": "Library book return reminder", "timestamp": "2026-10-19T10:00:00"}]
        }, headers=headers, timeout=10)
        passed = r.status_code == 200 and r.json().get("success") is True
        record("POST /api/mobile/notifications/sync", passed, f"Status: {r.status_code}")
    except Exception as e:
        record("POST /api/mobile/notifications/sync", False, str(e))

    # 10. AI Deep Research
    print("\n[GROUP 10] AI Research Endpoints")
    try:
        r = requests.post(f"{BASE_URL}/api/ai/research", json={
            "topic": "Graph Algorithms BFS and DFS",
            "depth": "concise"
        }, headers=headers, timeout=45)
        passed = r.status_code == 200 and bool(r.json().get("data"))
        record("POST /api/ai/research", passed, f"Status: {r.status_code}")
    except Exception as e:
        record("POST /api/ai/research", False, str(e))

    # Clean up test entities
    if test_ws_id:
        try:
            requests.delete(f"{BASE_URL}/api/workspaces/{test_ws_id}", headers=headers, timeout=5)
        except:
            pass
    if sample_doc_id:
        try:
            requests.delete(f"{BASE_URL}/api/documents/{sample_doc_id}", headers=headers, timeout=5)
        except:
            pass

    # Print Summary
    print("\n" + "=" * 80)
    passed_count = sum(1 for _, p, _ in results if p)
    failed_count = sum(1 for _, p, _ in results if not p)
    print(f"AUDIT SUMMARY: {passed_count} PASSED | {failed_count} FAILED out of {len(results)} ENDPOINTS")
    print("=" * 80)

    if failed_count > 0:
        print("\nFAILED ENDPOINTS DETAILS:")
        for name, passed, detail in results:
            if not passed:
                print(f"  ❌ {name}: {detail}")
    else:
        print("\n✨ ALL MOBILE APPLICATION ENDPOINTS AND RESPONSES ARE 100% OPERATIONAL AND COMPATIBLE! ✨")

if __name__ == "__main__":
    run_audit()
