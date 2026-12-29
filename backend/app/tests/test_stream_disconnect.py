import pytest
from unittest.mock import MagicMock, patch
from bson import ObjectId
from fastapi.testclient import TestClient

from main import app
from core.security import create_access_token
from database import get_db
from models.user_model import new_user_document


@pytest.fixture
def auth_client():
    db = get_db()
    email = "stream_disconnect_tester@localmind.ai"
    user = db.users.find_one({"email": email})
    if not user:
        doc = new_user_document("Stream Tester", email, "hash")
        res = db.users.insert_one(doc)
        user_id = res.inserted_id
    else:
        user_id = user["_id"]

    token = create_access_token({"sub": str(user_id)})
    client = TestClient(app, raise_server_exceptions=True)
    client.headers = {"Authorization": f"Bearer {token}"}
    yield client, user_id
    db.users.delete_one({"_id": user_id})


def test_ollama_stream_closes_on_disconnect(auth_client):
    """
    STREAM-01 Reproducer:
    Verifies that the underlying Ollama generator's close() method is called
    in a try/finally block when the event stream is closed or cancelled.
    Without try/finally: gen.close(), Ollama inference keeps running in the
    background after client disconnect, causing subsequent questions to hang.
    """
    client, user_id = auth_client

    mock_gen = MagicMock()
    mock_gen.__iter__.return_value = iter(["Token 1", "Token 2", "Token 3"])

    with patch("services.ollama_service.ollama_service.chat_stream", return_value=mock_gen):
        resp = client.post(
            "/api/chat",
            json={"message": "Long generation test", "stream": True},
        )
        assert resp.status_code == 200

        # Read only the first chunk and then close the response stream
        # (simulating client pressing Stop or closing connection)
        stream_iter = resp.iter_lines()
        first_line = next(stream_iter, None)
        assert first_line is not None
        resp.close()

        # The underlying Ollama generator MUST have been closed!
        assert mock_gen.close.called, "STREAM-01 Failure: Ollama stream was not closed when client disconnected!"


def test_workspace_rag_stream_closes_on_disconnect(auth_client):
    """
    STREAM-02 Reproducer:
    Verifies that for Workspace RAG streaming, when the client cancels or
    disconnects mid-stream, answer_from_context_stream's underlying generator
    is properly closed via gen.close().
    """
    client, user_id = auth_client
    db = get_db()

    # Create dummy workspace
    ws_doc = {
        "user_id": user_id,
        "name": "Disconnect WS",
        "document_ids": ["doc123"],
    }
    ws_res = db.workspaces.insert_one(ws_doc)
    ws_id = str(ws_res.inserted_id)

    mock_gen = MagicMock()
    mock_gen.__iter__.return_value = iter(["Token 1", "Token 2", "Token 3"])

    mock_chunks = [
        {
            "chunk_id": "c1",
            "document_id": "doc123",
            "text": "Relevant context text.",
            "original_filename": "doc.txt",
            "score": 0.9,
        }
    ]

    try:
        with patch("routers.chat_router.search_workspace", return_value=mock_chunks), \
             patch("services.ollama_service.ollama_service.answer_from_context_stream", return_value=mock_gen):
            resp = client.post(
                "/api/chat",
                json={"message": "What is in doc?", "workspace_id": ws_id, "stream": True},
            )
            assert resp.status_code == 200

            stream_iter = resp.iter_lines()
            first_line = next(stream_iter, None)
            assert first_line is not None
            resp.close()

            assert mock_gen.close.called, "STREAM-02 Failure: Workspace RAG Ollama generator was not closed on disconnect!"
    finally:
        db.workspaces.delete_one({"_id": ObjectId(ws_id)})

