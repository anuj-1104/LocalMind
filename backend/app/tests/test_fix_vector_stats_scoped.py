import os
import json
import uuid
from fastapi.testclient import TestClient
from main import app
from config import settings
from database import get_db
from bson import ObjectId

client = TestClient(app)


def test_vector_stats_scoped_to_calling_user():
    # 1. Create User A and User B
    uid_a = uuid.uuid4().hex[:8]
    uid_b = uuid.uuid4().hex[:8]

    res_a = client.post(
        "/api/auth/register",
        json={"name": "User A", "email": f"usera_{uid_a}@example.com", "password": "Password123!"},
    )
    assert res_a.status_code == 200
    token_a = res_a.json()["data"]["access_token"]
    user_a_id = res_a.json()["data"]["user"]["id"]

    res_b = client.post(
        "/api/auth/register",
        json={"name": "User B", "email": f"userb_{uid_b}@example.com", "password": "Password123!"},
    )
    assert res_b.status_code == 200
    token_b = res_b.json()["data"]["access_token"]
    user_b_id = res_b.json()["data"]["user"]["id"]

    # 2. Create a mock document and index files on disk for User A
    doc_a_id = str(ObjectId())
    db = get_db()
    db.documents.insert_one({
        "_id": ObjectId(doc_a_id),
        "user_id": ObjectId(user_a_id),
        "original_filename": "secret_doc_a.txt",
        "status": "ready",
        "total_chunks": 10,
    })

    doc_dir = os.path.join(settings.VECTOR_STORE_DIRECTORY, doc_a_id)
    os.makedirs(doc_dir, exist_ok=True)
    faiss_file = os.path.join(doc_dir, "index.faiss")
    chunks_file = os.path.join(doc_dir, "chunks.json")
    with open(faiss_file, "wb") as f:
        f.write(b"fake faiss index data bytes for testing" * 10)
    with open(chunks_file, "w", encoding="utf-8") as f:
        json.dump([{"chunk_id": "c1", "text": "hello"}], f)

    try:
        # User A requests vector-stats: should see their document index
        headers_a = {"Authorization": f"Bearer {token_a}"}
        stats_a_res = client.get("/api/search/vector-stats", headers=headers_a)
        assert stats_a_res.status_code == 200
        stats_a = stats_a_res.json()["data"]
        assert stats_a["total_indices_on_disk"] >= 2  # index.faiss + chunks.json
        assert stats_a["storage_size_bytes"] > 0

        # User B requests vector-stats: must NOT see User A's vector indices or bytes!
        headers_b = {"Authorization": f"Bearer {token_b}"}
        stats_b_res = client.get("/api/search/vector-stats", headers=headers_b)
        assert stats_b_res.status_code == 200
        stats_b = stats_b_res.json()["data"]
        assert stats_b["total_indices_on_disk"] == 0
        assert stats_b["storage_size_bytes"] == 0
        assert stats_b["cached_indices"] == 0
        assert stats_b["cached_vectors_count"] == 0

    finally:
        # Cleanup mock files on disk
        if os.path.exists(faiss_file):
            os.remove(faiss_file)
        if os.path.exists(chunks_file):
            os.remove(chunks_file)
        if os.path.exists(doc_dir):
            try:
                os.rmdir(doc_dir)
            except OSError:
                pass
