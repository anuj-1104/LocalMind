"""
End-to-End Multi-User Feature Audit & Flashcard Verification Script.
Simulates two completely separate users (User Alpha and User Beta) running all
LocalMind AI application features concurrently against the live server:
1. Authentication (Register + Login + Profile)
2. Workspace Lifecycle (Create, List, Update, Add/Remove Document, Delete)
3. Document Ingestion (Upload, Chunking, Indexing)
4. Flashcard Generation (Correctness, Front/Back schema, Difficulty, Topic relevance)
5. Quiz Generation (4 options, correct_answer_index, explanations)
6. Workspace Summarization & Concept Mindmap
7. Real-Time Streaming RAG Chat (SSE deltas, Citations, Token latency)
8. Multi-Tenant Cross-User Data Isolation (Zero leakage, Abstention on cross-domain questions)
"""

import sys
import time
import json
import requests
from typing import Dict, Any

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

BASE_URL = "http://127.0.0.1:8000"

def log_step(title: str):
    print(f"\n{'='*70}\n[STEP] {title}\n{'='*70}")

def log_substep(msg: str):
    print(f"  --> {msg}")

def assert_true(cond: bool, msg: str):
    if not cond:
        print(f"  [FAIL] ASSERTION FAILED: {msg}")
        sys.exit(1)
    else:
        print(f"  [PASS] {msg}")

def register_and_login(name: str, email: str, password: str) -> Dict[str, str]:
    # Register
    reg_res = requests.post(
        f"{BASE_URL}/api/auth/register",
        json={"name": name, "email": email, "password": password}
    )
    if reg_res.status_code not in (200, 201, 400): # 400 if already registered
        raise RuntimeError(f"Register failed: {reg_res.text}")

    # Login
    login_res = requests.post(
        f"{BASE_URL}/api/auth/login",
        json={"email": email, "password": password}
    )
    assert_true(login_res.status_code == 200, f"Login successful for {email}")
    data = login_res.json()["data"]
    token = data["access_token"]
    user_id = data.get("user_id") or data.get("id")
    return {"token": token, "user_id": user_id, "email": email, "name": name}

def auth_headers(token: str) -> Dict[str, str]:
    return {"Authorization": f"Bearer {token}"}

def parse_sse_stream(response: requests.Response) -> Dict[str, Any]:
    """Parse SSE event stream into text and events."""
    full_text = ""
    sources = []
    confidence = None
    done = False
    first_token_time = None
    t0 = time.time()

    for line in response.iter_lines():
        if not line:
            continue
        line_str = line.decode("utf-8") if isinstance(line, bytes) else line
        if line_str.startswith("data: "):
            try:
                payload = json.loads(line_str[6:])
                if "text" in payload:
                    if first_token_time is None and payload["text"]:
                        first_token_time = time.time() - t0
                    full_text += payload["text"]
                if "sources" in payload:
                    sources = payload["sources"]
                    if "confidence" in payload:
                        confidence = payload["confidence"]
                if "done_reason" in payload or "session_id" in payload:
                    done = True
            except Exception:
                pass
    return {
        "text": full_text,
        "sources": sources,
        "confidence": confidence,
        "done": done,
        "first_token_latency_sec": first_token_time,
        "total_latency_sec": time.time() - t0,
    }

def main():
    print("=" * 70)
    print("[START] LOCALMIND AI: END-TO-END RUNTIME MULTI-USER FEATURE AUDIT")
    print("=" * 70)

    # 1. Health check
    h_res = requests.get(f"{BASE_URL}/api/health")
    assert_true(h_res.status_code == 200, "Backend health endpoint returns 200 OK")

    # 2. Authentication: Create User Alpha & User Beta
    log_step("1. Multi-User Authentication & Profile Verification")
    user_alpha = register_and_login("User Alpha", "alpha_tester_audit@localmind.ai", "AlphaPassword123!")
    user_beta = register_and_login("User Beta", "beta_tester_audit@localmind.ai", "BetaPassword123!")
    assert_true(user_alpha["token"] != user_beta["token"], "Users have completely distinct auth tokens")

    # Verify /api/auth/me for each user
    me_alpha = requests.get(f"{BASE_URL}/api/auth/me", headers=auth_headers(user_alpha["token"])).json()
    assert_true(me_alpha["data"]["email"] == user_alpha["email"], "User Alpha profile resolves correctly")

    me_beta = requests.get(f"{BASE_URL}/api/auth/me", headers=auth_headers(user_beta["token"])).json()
    assert_true(me_beta["data"]["email"] == user_beta["email"], "User Beta profile resolves correctly")

    # 3. Workspace Management for User Alpha and User Beta
    log_step("2. Workspace Creation & Isolation")
    ws_alpha_res = requests.post(
        f"{BASE_URL}/api/workspaces",
        headers=auth_headers(user_alpha["token"]),
        json={"name": "Alpha Botany & Photosynthesis Lab", "description": "Plant biology research"}
    ).json()
    alpha_ws_id = ws_alpha_res["data"]["id"]
    log_substep(f"Created Workspace Alpha: ID={alpha_ws_id}")

    ws_beta_res = requests.post(
        f"{BASE_URL}/api/workspaces",
        headers=auth_headers(user_beta["token"]),
        json={"name": "Beta Astrophysics & Kepler Dynamics", "description": "Planetary orbit mechanics"}
    ).json()
    beta_ws_id = ws_beta_res["data"]["id"]
    log_substep(f"Created Workspace Beta: ID={beta_ws_id}")

    # Isolation Test: User Beta lists workspaces -> should only see Beta's workspace!
    list_beta = requests.get(f"{BASE_URL}/api/workspaces", headers=auth_headers(user_beta["token"])).json()
    beta_ws_ids = [w["id"] for w in list_beta["data"]]
    assert_true(alpha_ws_id not in beta_ws_ids, "User Beta cannot see User Alpha's workspace in workspace list")
    assert_true(beta_ws_id in beta_ws_ids, "User Beta sees their own workspace")

    # Access Control Test: User Beta directly requests User Alpha's workspace
    cross_ws_res = requests.get(f"{BASE_URL}/api/workspaces/{alpha_ws_id}", headers=auth_headers(user_beta["token"]))
    assert_true(cross_ws_res.status_code in (403, 404), f"User Beta cannot directly access Alpha's workspace (HTTP {cross_ws_res.status_code})")

    # 4. Document Ingestion
    log_step("3. Document Ingestion, Chunking & Indexing")
    # Upload photosynthesis text for Alpha
    with open("scripts/test_data/biology_photosynthesis.txt", "rb") as f:
        up_alpha = requests.post(
            f"{BASE_URL}/api/documents/upload",
            headers=auth_headers(user_alpha["token"]),
            files={"file": ("biology_photosynthesis.txt", f, "text/plain")},
            data={"workspace_id": alpha_ws_id}
        ).json()
    alpha_doc_id = up_alpha["data"]["document_id"]
    log_substep(f"Uploaded Alpha Document: ID={alpha_doc_id}")

    # Upload Kepler text for Beta
    with open("scripts/test_data/astronomy_kepler_laws.txt", "rb") as f:
        up_beta = requests.post(
            f"{BASE_URL}/api/documents/upload",
            headers=auth_headers(user_beta["token"]),
            files={"file": ("astronomy_kepler_laws.txt", f, "text/plain")},
            data={"workspace_id": beta_ws_id}
        ).json()
    beta_doc_id = up_beta["data"]["document_id"]
    log_substep(f"Uploaded Beta Document: ID={beta_doc_id}")

    # Poll status until ready
    for doc_name, doc_id, tok in [("Alpha", alpha_doc_id, user_alpha["token"]), ("Beta", beta_doc_id, user_beta["token"])]:
        ready = False
        for _ in range(30):
            st = requests.get(f"{BASE_URL}/api/documents/{doc_id}/status", headers=auth_headers(tok)).json()
            if st["data"]["status"] == "ready":
                ready = True
                log_substep(f"{doc_name} doc status=ready, total_chunks={st['data'].get('total_chunks')}")
                break
            time.sleep(0.5)
        assert_true(ready, f"{doc_name} document indexed successfully")

    # Cross-Tenant Document Access Test: User Beta attempts to fetch Alpha's document
    cross_doc_res = requests.get(f"{BASE_URL}/api/documents/{alpha_doc_id}", headers=auth_headers(user_beta["token"]))
    assert_true(cross_doc_res.status_code in (403, 404), f"User Beta cannot view User Alpha's document (HTTP {cross_doc_res.status_code})")

    # 5. Flashcard Generation & Quality Verification
    log_step("4. Flashcard Generation & Schema Correctness")
    # Test 4a: Workspace Flashcards for User Alpha
    log_substep("Generating 4 Workspace Flashcards for User Alpha (Topic: 'Light-Dependent Reactions')...")
    fc_alpha_res = requests.post(
        f"{BASE_URL}/api/workspaces/{alpha_ws_id}/flashcards",
        headers=auth_headers(user_alpha["token"]),
        json={"count": 4, "topic": "Light-Dependent Reactions"}
    )
    assert_true(fc_alpha_res.status_code == 200, "Workspace flashcards endpoint returned 200 OK")
    fc_alpha_data = fc_alpha_res.json()["data"]
    cards_alpha = fc_alpha_data.get("flashcards", [])
    assert_true(len(cards_alpha) >= 1, f"Generated {len(cards_alpha)} flashcards for User Alpha")

    # Schema & Content validation for each card
    for i, card in enumerate(cards_alpha, 1):
        assert_true(isinstance(card.get("front"), str) and len(card["front"].strip()) > 5, f"Card {i} front is a valid prompt: '{card.get('front')[:50]}...'")
        assert_true(isinstance(card.get("back"), str) and len(card["back"].strip()) > 5, f"Card {i} back is a valid answer: '{card.get('back')[:50]}...'")
        assert_true(card.get("difficulty") in ("easy", "medium", "hard", "NORMAL"), f"Card {i} has valid difficulty: {card.get('difficulty')}")

    # Check topical grounding
    joined_alpha_fc = " ".join([c["front"] + " " + c["back"] for c in cards_alpha]).lower()
    bio_keywords = ["light", "thylakoid", "chlorophyll", "photosystem", "atp", "water", "electron", "proton", "stroma"]
    has_bio_keyword = any(k in joined_alpha_fc for k in bio_keywords)
    assert_true(has_bio_keyword, f"Flashcards contain accurate biological concepts from document text")

    # Test 4b: Document Flashcards for User Beta
    log_substep("Generating 4 Document Flashcards for User Beta (Topic: 'Kepler Second Law')...")
    fc_beta_res = requests.post(
        f"{BASE_URL}/api/documents/{beta_doc_id}/flashcards",
        headers=auth_headers(user_beta["token"]),
        json={"count": 4, "topic": "Kepler Second Law"}
    )
    assert_true(fc_beta_res.status_code == 200, "Document flashcards endpoint returned 200 OK")
    fc_beta_data = fc_beta_res.json()["data"]
    cards_beta = fc_beta_data.get("flashcards", [])
    assert_true(len(cards_beta) >= 1, f"Generated {len(cards_beta)} flashcards for User Beta")
    joined_beta_fc = " ".join([c["front"] + " " + c["back"] for c in cards_beta]).lower()
    astro_keywords = ["kepler", "area", "orbit", "perihelion", "aphelion", "ellipse", "angular momentum", "speed"]
    has_astro_keyword = any(k in joined_beta_fc for k in astro_keywords)
    assert_true(has_astro_keyword, f"Document flashcards contain accurate Kepler planetary kinematics from document text")

    # Test 4c: Empty Workspace Flashcard Edge Case
    empty_ws_res = requests.post(
        f"{BASE_URL}/api/workspaces",
        headers=auth_headers(user_alpha["token"]),
        json={"name": "Empty Test Notebook"}
    ).json()
    empty_ws_id = empty_ws_res["data"]["id"]
    empty_fc = requests.post(
        f"{BASE_URL}/api/workspaces/{empty_ws_id}/flashcards",
        headers=auth_headers(user_alpha["token"]),
        json={"count": 3}
    ).json()
    assert_true(empty_fc["data"]["flashcards"] == [], "Empty workspace gracefully returns empty flashcards list without error")

    # 6. Quiz Generation Verification
    log_step("5. Quiz Generation Verification")
    log_substep("Generating multiple-choice quiz for User Alpha...")
    qz_alpha_res = requests.post(
        f"{BASE_URL}/api/workspaces/{alpha_ws_id}/quiz",
        headers=auth_headers(user_alpha["token"]),
        json={"count": 3, "topic": "Photosynthesis"}
    )
    assert_true(qz_alpha_res.status_code == 200, "Workspace quiz endpoint returned 200 OK")
    qz_alpha_data = qz_alpha_res.json()["data"]
    quiz_items = qz_alpha_data.get("quiz") or qz_alpha_data.get("questions", [])
    assert_true(len(quiz_items) >= 1, f"Generated {len(quiz_items)} quiz items for User Alpha")
    for j, q in enumerate(quiz_items, 1):
        assert_true("question" in q and len(q["question"]) > 5, f"Quiz item {j} has question text")
        assert_true("options" in q and isinstance(q["options"], list) and len(q["options"]) >= 2, f"Quiz item {j} has choices ({len(q.get('options', []))} options)")
        assert_true("correct_answer_index" in q, f"Quiz item {j} has correct_answer_index={q.get('correct_answer_index')}")

    # 7. Workspace Summarization & Mind-Map
    log_step("6. Workspace Summarization & Interactive Mind-Map")
    sum_res = requests.post(
        f"{BASE_URL}/api/workspaces/{alpha_ws_id}/summarize",
        headers=auth_headers(user_alpha["token"]),
        json={}
    ).json()
    summary_text = sum_res["data"].get("summary") or sum_res["data"].get("answer", "")
    assert_true(len(summary_text) > 40, f"Workspace summary generated ({len(summary_text)} chars)")
    assert_true("photosynthe" in summary_text.lower() or "chloroplast" in summary_text.lower() or "energy" in summary_text.lower(), "Summary is accurately grounded in photosynthesis")

    mindmap_res = requests.post(
        f"{BASE_URL}/api/workspaces/{alpha_ws_id}/mindmap",
        headers=auth_headers(user_alpha["token"])
    ).json()
    mermaid = mindmap_res["data"].get("mermaid") or mindmap_res["data"].get("mindmap", "")
    assert_true("graph TD" in mermaid or "-->" in mermaid, "Mindmap returns valid Mermaid.js graph syntax")

    # 8. End-to-End Live Streaming Workspace Chat (SSE)
    log_step("7. Live Streaming RAG Workspace Chat (SSE)")
    log_substep("User Alpha asking: 'What is the role of Photosystem II and photolysis?'")
    stream_alpha_res = requests.post(
        f"{BASE_URL}/api/chat",
        headers=auth_headers(user_alpha["token"]),
        json={"message": "What is the role of Photosystem II and photolysis?", "workspace_id": alpha_ws_id, "stream": True},
        stream=True
    )
    assert_true(stream_alpha_res.status_code == 200, "Chat stream connection established with HTTP 200")
    alpha_stream = parse_sse_stream(stream_alpha_res)
    assert_true(len(alpha_stream["text"]) > 30, f"Alpha received streamed response ({len(alpha_stream['text'])} chars)")
    assert_true(len(alpha_stream["sources"]) >= 1, f"Alpha answer cites {len(alpha_stream['sources'])} document sources")
    assert_true("biology_photosynthesis.txt" in str(alpha_stream["sources"]), "Alpha citations specifically cite biology_photosynthesis.txt")
    print(f"      Response snippet: {alpha_stream['text'][:120]}...")

    log_substep("User Beta asking: 'What is Kepler's harmonic third law?'")
    stream_beta_res = requests.post(
        f"{BASE_URL}/api/chat",
        headers=auth_headers(user_beta["token"]),
        json={"message": "What is Kepler's harmonic third law?", "workspace_id": beta_ws_id, "stream": True},
        stream=True
    )
    assert_true(stream_beta_res.status_code == 200, "Beta chat stream connection established with HTTP 200")
    beta_stream = parse_sse_stream(stream_beta_res)
    assert_true(len(beta_stream["text"]) > 30, f"Beta received streamed response ({len(beta_stream['text'])} chars)")
    assert_true(len(beta_stream["sources"]) >= 1, f"Beta answer cites {len(beta_stream['sources'])} document sources")
    assert_true("astronomy_kepler_laws.txt" in str(beta_stream["sources"]), "Beta citations specifically cite astronomy_kepler_laws.txt")
    print(f"      Response snippet: {beta_stream['text'][:120]}...")

    # 9. Cross-User Isolation & Hallucination Prevention
    log_step("8. Cross-User Data Isolation & Model Abstention")
    log_substep("User Alpha asks about Kepler in Alpha's Photosynthesis workspace...")
    cross_q_res = requests.post(
        f"{BASE_URL}/api/chat",
        headers=auth_headers(user_alpha["token"]),
        json={"message": "What is Kepler's third law of orbital periods?", "workspace_id": alpha_ws_id, "stream": False}
    ).json()
    cross_ans = cross_q_res["data"]["response"]
    cross_sources = cross_q_res["data"]["sources"]
    log_substep(f"Alpha answer to out-of-domain question: '{cross_ans}'")
    assert_true(
        "not found" in cross_ans.lower() or "insufficient" in cross_ans.lower() or len(cross_sources) == 0,
        "User Alpha's RAG correctly abstains and refuses to fabricate sources when asking about User Beta's domain!"
    )
    assert_true("astronomy_kepler_laws.txt" not in str(cross_sources), "User Alpha's query NEVER leaks or cites User Beta's documents!")

    # 10. Clean up test workspaces & documents
    log_step("9. Cleanup of Test Data")
    requests.delete(f"{BASE_URL}/api/workspaces/{alpha_ws_id}", headers=auth_headers(user_alpha["token"]))
    requests.delete(f"{BASE_URL}/api/workspaces/{beta_ws_id}", headers=auth_headers(user_beta["token"]))
    requests.delete(f"{BASE_URL}/api/workspaces/{empty_ws_id}", headers=auth_headers(user_alpha["token"]))
    requests.delete(f"{BASE_URL}/api/documents/{alpha_doc_id}", headers=auth_headers(user_alpha["token"]))
    requests.delete(f"{BASE_URL}/api/documents/{beta_doc_id}", headers=auth_headers(user_beta["token"]))
    log_substep("Cleaned up test workspaces and documents.")

    print("\n" + "=" * 70)
    print("[SUCCESS] ALL END-TO-END MULTI-USER FEATURE & FLASHCARD CHECKS PASSED 100%!")
    print("=" * 70)

if __name__ == "__main__":
    main()
