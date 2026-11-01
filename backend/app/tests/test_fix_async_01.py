import pytest
from fastapi.testclient import TestClient
from unittest.mock import patch

from main import app
from core.security import create_access_token
from database import get_db
from models.user_model import new_user_document


@pytest.fixture
def auth_client():
    db = get_db()
    user = db.users.find_one({"email": "async01_test@example.com"})
    if not user:
        doc = new_user_document("Async01 Test", "async01_test@example.com", "hash")
        res = db.users.insert_one(doc)
        user_id = res.inserted_id
    else:
        user_id = user["_id"]

    token = create_access_token({"sub": str(user_id)})
    client = TestClient(app, raise_server_exceptions=True)
    client.headers = {"Authorization": f"Bearer {token}"}
    return client


def test_stream_chat_endpoint_does_not_raise_type_error(auth_client):
    """
    Reproduces ASYNC-01:
    POST /api/stream/chat delegates to chat_endpoint with 'await'.
    If stream_chat awaits a synchronous function returning StreamingResponse,
    it raises: TypeError: object StreamingResponse can't be used in 'await' expression.
    """
    with patch("services.ollama_service.ollama_service.chat_stream", return_value=iter(["Hello", " world"])):
        resp = auth_client.post(
            "/api/stream/chat",
            json={"message": "hello test"},
        )
        assert resp.status_code == 200
        assert "text/event-stream" in resp.headers["content-type"]
