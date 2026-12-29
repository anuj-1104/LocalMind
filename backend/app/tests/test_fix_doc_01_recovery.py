import os
import time
import pytest
from bson import ObjectId
from fastapi.testclient import TestClient
from unittest.mock import patch

from main import app
from core.security import create_access_token
from database import get_db
from models.user_model import new_user_document


@pytest.fixture
def test_user_and_client():
    db = get_db()
    user = db.users.find_one({"email": "doc_recovery_test@example.com"})
    if not user:
        doc = new_user_document("Doc Recovery Test", "doc_recovery_test@example.com", "hash")
        res = db.users.insert_one(doc)
        user_id = res.inserted_id
    else:
        user_id = user["_id"]

    token = create_access_token({"sub": str(user_id)})
    client = TestClient(app)
    headers = {"Authorization": f"Bearer {token}"}
    return user_id, client, headers


def test_document_etag_invalidates_on_status_change(test_user_and_client):
    user_id, client, headers = test_user_and_client
    db = get_db()

    # Create dummy document in processing state
    doc_id = db.documents.insert_one({
        "user_id": user_id,
        "filename": "etag_test.txt",
        "original_filename": "etag_test.txt",
        "file_type": "txt",
        "status": "processing",
        "total_chunks": 0,
        "uploaded_at": "2026-11-14T10:00:00Z",
    }).inserted_id

    # 1. Fetch document list
    res1 = client.get("/api/documents", headers=headers)
    assert res1.status_code == 200
    etag1 = res1.headers.get("ETag")
    assert etag1 is not None

    # 2. Re-fetch with If-None-Match should return 304
    res_cached = client.get("/api/documents", headers={**headers, "If-None-Match": etag1})
    assert res_cached.status_code == 304

    # 3. Transition document status to ready
    db.documents.update_one(
        {"_id": doc_id},
        {"$set": {"status": "ready", "total_chunks": 5, "updated_at": "2026-11-14T10:05:00Z"}}
    )

    # 4. Fetch with previous ETag - MUST NOT be 304, must be 200 with new ETag
    res2 = client.get("/api/documents", headers={**headers, "If-None-Match": etag1})
    assert res2.status_code == 200
    etag2 = res2.headers.get("ETag")
    assert etag2 != etag1, f"ETag did not change! Old={etag1}, New={etag2}"

    # Clean up
    db.documents.delete_one({"_id": doc_id})


def test_single_use_view_ticket(test_user_and_client, tmp_path):
    user_id, client, headers = test_user_and_client
    db = get_db()

    # Create a real dummy file in uploads
    from utils.file_utils import get_upload_path
    filename = "test_ticket_doc.txt"
    filepath = get_upload_path("documents", filename)
    with open(filepath, "w", encoding="utf-8") as f:
        f.write("Secret content inside document")

    doc_id = db.documents.insert_one({
        "user_id": user_id,
        "filename": filename,
        "original_filename": filename,
        "file_type": "txt",
        "file_path": filepath,
        "status": "ready",
        "uploaded_at": "2026-11-14T10:00:00Z",
    }).inserted_id

    try:
        # 1. Request a view ticket
        ticket_res = client.post(f"/api/documents/{doc_id}/view-ticket", headers=headers)
        assert ticket_res.status_code == 200
        ticket_data = ticket_res.json()["data"]
        ticket = ticket_data["ticket"]
        assert ticket

        # 2. View file using ticket (NO Authorization header needed)
        view_res1 = client.get(f"/api/documents/{doc_id}/file?ticket={ticket}")
        assert view_res1.status_code == 200
        assert b"Secret content inside document" in view_res1.content

        # 3. Second access with same ticket MUST fail with 401 (single-use)
        view_res2 = client.get(f"/api/documents/{doc_id}/file?ticket={ticket}")
        assert view_res2.status_code == 401
    finally:
        # Clean up
        db.documents.delete_one({"_id": doc_id})
        db.view_tickets.delete_many({"document_id": str(doc_id)})
        if os.path.exists(filepath):
            os.remove(filepath)
