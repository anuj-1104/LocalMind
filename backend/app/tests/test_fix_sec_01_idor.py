import pytest
from fastapi.testclient import TestClient

from main import app
from core.security import create_access_token
from database import get_db
from models.user_model import new_user_document
from models.document_model import new_document


@pytest.fixture(scope="module")
def setup_users_and_resources():
    db = get_db()
    
    # User A
    user_a = db.users.find_one({"email": "usera_sec01@example.com"})
    if not user_a:
        doc = new_user_document("User A", "usera_sec01@example.com", "hash_a")
        res = db.users.insert_one(doc)
        user_a_id = res.inserted_id
    else:
        user_a_id = user_a["_id"]
    token_a = create_access_token({"sub": str(user_a_id)})

    # User B
    user_b = db.users.find_one({"email": "userb_sec01@example.com"})
    if not user_b:
        doc = new_user_document("User B", "userb_sec01@example.com", "hash_b")
        res = db.users.insert_one(doc)
        user_b_id = res.inserted_id
    else:
        user_b_id = user_b["_id"]
    token_b = create_access_token({"sub": str(user_b_id)})

    # User A's workspace
    ws_a = db.workspaces.find_one({"user_id": user_a_id, "name": "Workspace A"})
    if not ws_a:
        res = db.workspaces.insert_one({
            "user_id": user_a_id,
            "name": "Workspace A",
            "description": "User A private workspace",
            "document_ids": [],
            "status": "ready"
        })
        ws_a_id = str(res.inserted_id)
    else:
        ws_a_id = str(ws_a["_id"])

    # User B's workspace
    ws_b = db.workspaces.find_one({"user_id": user_b_id, "name": "Workspace B"})
    if not ws_b:
        res = db.workspaces.insert_one({
            "user_id": user_b_id,
            "name": "Workspace B",
            "description": "User B workspace",
            "document_ids": [],
            "status": "ready"
        })
        ws_b_id = str(res.inserted_id)
    else:
        ws_b_id = str(ws_b["_id"])

    # User A's document
    doc_a = db.documents.find_one({"user_id": user_a_id, "original_filename": "secret_a.txt"})
    if not doc_a:
        d = new_document(user_a_id, "secret_a.txt", "stored_secret_a.txt", "txt", "dummy_path", 100)
        d["status"] = "ready"
        res = db.documents.insert_one(d)
        doc_a_id = str(res.inserted_id)
    else:
        doc_a_id = str(doc_a["_id"])

    client = TestClient(app, raise_server_exceptions=False)
    headers_b = {"Authorization": f"Bearer {token_b}"}

    return {
        "client": client,
        "headers_b": headers_b,
        "user_a_id": str(user_a_id),
        "user_b_id": str(user_b_id),
        "ws_a_id": ws_a_id,
        "ws_b_id": ws_b_id,
        "doc_a_id": doc_a_id,
    }


def test_user_b_cannot_generate_flashcards_on_user_a_workspace(setup_users_and_resources):
    c = setup_users_and_resources["client"]
    h = setup_users_and_resources["headers_b"]
    ws_a_id = setup_users_and_resources["ws_a_id"]

    # Flashcards endpoint must reject User B with 404 Not Found
    resp = c.post(f"/api/workspaces/{ws_a_id}/flashcards", json={"topic": "financial secrets"}, headers=h)
    assert resp.status_code == 404


def test_user_b_cannot_generate_quiz_on_user_a_workspace(setup_users_and_resources):
    c = setup_users_and_resources["client"]
    h = setup_users_and_resources["headers_b"]
    ws_a_id = setup_users_and_resources["ws_a_id"]

    # Quiz endpoint must reject User B with 404 Not Found
    resp = c.post(f"/api/workspaces/{ws_a_id}/quiz", json={"topic": "financial secrets"}, headers=h)
    assert resp.status_code == 404


def test_user_b_cannot_generate_study_guide_on_user_a_workspace(setup_users_and_resources):
    c = setup_users_and_resources["client"]
    h = setup_users_and_resources["headers_b"]
    ws_a_id = setup_users_and_resources["ws_a_id"]

    # Study guide endpoint must reject User B with 404 Not Found
    resp = c.post(f"/api/workspaces/{ws_a_id}/study-guide", json={"topic": "financial secrets"}, headers=h)
    assert resp.status_code == 404


def test_user_b_cannot_query_user_a_workspace_via_langchain(setup_users_and_resources):
    c = setup_users_and_resources["client"]
    h = setup_users_and_resources["headers_b"]
    ws_a_id = setup_users_and_resources["ws_a_id"]

    # LangChain endpoint must reject User B querying User A's workspace with 404 Not Found
    resp = c.post("/api/ai/langchain/ask", json={"question": "what is this?", "workspace_id": ws_a_id}, headers=h)
    assert resp.status_code == 404


def test_user_b_cannot_query_user_a_document_via_langchain(setup_users_and_resources):
    c = setup_users_and_resources["client"]
    h = setup_users_and_resources["headers_b"]
    doc_a_id = setup_users_and_resources["doc_a_id"]

    # LangChain endpoint must reject User B querying User A's document with 404 Not Found
    resp = c.post("/api/ai/langchain/ask", json={"question": "what is this?", "document_id": doc_a_id}, headers=h)
    assert resp.status_code == 404


def test_user_b_cannot_attach_user_a_document_to_user_b_workspace(setup_users_and_resources):
    c = setup_users_and_resources["client"]
    h = setup_users_and_resources["headers_b"]
    ws_b_id = setup_users_and_resources["ws_b_id"]
    doc_a_id = setup_users_and_resources["doc_a_id"]

    # User B attaching User A's document to User B's workspace must fail with 404
    resp = c.post(f"/api/workspaces/{ws_b_id}/documents/{doc_a_id}", headers=h)
    assert resp.status_code == 404


def test_all_workspace_endpoints_reject_idor(setup_users_and_resources):
    c = setup_users_and_resources["client"]
    h = setup_users_and_resources["headers_b"]
    ws_a_id = setup_users_and_resources["ws_a_id"]
    doc_a_id = setup_users_and_resources["doc_a_id"]

    # 1. GET workspace
    assert c.get(f"/api/workspaces/{ws_a_id}", headers=h).status_code == 404
    # 2. PUT workspace
    assert c.put(f"/api/workspaces/{ws_a_id}", json={"name": "Hacked"}, headers=h).status_code == 404
    # 3. DELETE workspace
    assert c.delete(f"/api/workspaces/{ws_a_id}", headers=h).status_code == 404
    # 4. Backup workspace
    assert c.post(f"/api/workspaces/{ws_a_id}/backup", headers=h).status_code == 404
    # 5. List workspace documents
    assert c.get(f"/api/workspaces/{ws_a_id}/documents", headers=h).status_code == 404
    # 6. Offline index
    assert c.get(f"/api/workspaces/{ws_a_id}/offline-index", headers=h).status_code == 404
    # 7. Ask workspace
    assert c.post(f"/api/workspaces/{ws_a_id}/ask", json={"question": "hello"}, headers=h).status_code == 404
    # 8. Summarize workspace
    assert c.post(f"/api/workspaces/{ws_a_id}/summarize", headers=h).status_code == 404
    # 9. Mindmap workspace
    assert c.post(f"/api/workspaces/{ws_a_id}/mindmap", headers=h).status_code == 404
    # 10. Stream workspace
    assert c.post(f"/api/stream/workspaces/{ws_a_id}", json={"question": "hello"}, headers=h).status_code == 404
    # 11. Mobile Voice ask workspace IDOR
    assert c.post("/api/mobile/voice/ask", json={"question": "hello", "workspace_id": ws_a_id}, headers=h).status_code == 404
