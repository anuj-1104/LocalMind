import pytest
from bson import ObjectId
from unittest.mock import patch
from fastapi.testclient import TestClient

from main import app
from core.security import create_access_token
from database import get_db
from models.user_model import new_user_document
from models.workspace_model import new_workspace
from models.document_model import new_document


@pytest.fixture
def test_setup():
    db = get_db()
    # Create test user
    email = "ws_rag_stream_repro@example.com"
    user = db.users.find_one({"email": email})
    if not user:
        doc = new_user_document("Repro User", email, "hash")
        res = db.users.insert_one(doc)
        user_id = res.inserted_id
    else:
        user_id = user["_id"]

    token = create_access_token({"sub": str(user_id)})
    client = TestClient(app, raise_server_exceptions=True)
    client.headers = {"Authorization": f"Bearer {token}"}

    # Create document
    doc_meta = new_document(
        user_id=user_id,
        original_filename="sample_guide.txt",
        stored_filename="sample_guide_123.txt",
        file_type="txt",
        file_path="uploads/sample_guide.txt",
        total_chunks=2,
    )
    doc_meta["status"] = "ready"
    doc_meta["total_chunks"] = 2
    doc_res = db.documents.insert_one(doc_meta)
    doc_id = str(doc_res.inserted_id)

    # Create workspace with document attached
    ws_doc = new_workspace(
        user_id=user_id,
        name="Repro Workspace",
        description="Testing workspace RAG stream",
    )
    ws_doc["document_ids"] = [doc_id]
    ws_res = db.workspaces.insert_one(ws_doc)
    workspace_id = str(ws_res.inserted_id)

    yield {
        "client": client,
        "user_id": user_id,
        "doc_id": doc_id,
        "workspace_id": workspace_id,
    }

    # Cleanup
    db.users.delete_one({"_id": user_id})
    db.documents.delete_one({"_id": ObjectId(doc_id)})
    db.workspaces.delete_one({"_id": ObjectId(workspace_id)})


def test_workspace_rag_stream_reproduces_unbound_local_error(test_setup):
    """
    Test reproducing the critical bug where asking a question in a workspace
    raises UnboundLocalError: cannot access local variable 'rag_sources'
    where it is not associated with a value.
    """
    client = test_setup["client"]
    ws_id = test_setup["workspace_id"]
    doc_id = test_setup["doc_id"]

    mock_chunks = [
        {
            "chunk_id": "c1",
            "document_id": doc_id,
            "text": "LocalMind is an offline AI assistant that runs locally on your computer.",
            "original_filename": "sample_guide.txt",
            "score": 0.85,
        }
    ]

    with patch("routers.chat_router.search_workspace", return_value=mock_chunks), \
         patch("services.ollama_service.ollama_service.answer_from_context_stream", return_value=iter(["LocalMind ", "is ", "offline."])):

        resp = client.post(
            "/api/chat",
            json={
                "message": "What is LocalMind?",
                "workspace_id": ws_id,
                "stream": True,
            },
        )

        assert resp.status_code == 200
        content = resp.text

        # Verify whether the UnboundLocalError occurred
        assert "UnboundLocalError" not in content, f"Bug reproduced! Stream crashed with: {content}"
        assert "cannot access local variable 'rag_sources'" not in content, f"rag_sources UnboundLocalError found in: {content}"
        assert "event: delta" in content
        assert "LocalMind" in content
        assert "event: done" in content
