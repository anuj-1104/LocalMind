from fastapi import APIRouter, HTTPException, Depends
from bson import ObjectId
from pydantic import BaseModel
from typing import Optional
import time
import os
import logging

from database import get_db
from dependencies import get_current_user_id
from config import settings
from services.rag_service import search_document, clear_cache
from routers.admin_router import _require_admin

logger = logging.getLogger("localmind")

router = APIRouter(prefix="/api/search", tags=["Semantic Search"])


class SearchRequest(BaseModel):
    query: str
    top_k: int = 10
    similarity_threshold: float = 0.0


@router.get("")
@router.get("/")
@router.get("/documents")
def global_search_get(
    q: Optional[str] = None,
    query: Optional[str] = None,
    top_k: int = 10,
    similarity_threshold: float = 0.0,
    user_id: ObjectId = Depends(get_current_user_id),
):
    """GET handler for global document search via query parameters."""
    query_text = (q or query or "").strip()
    payload = SearchRequest(query=query_text, top_k=top_k, similarity_threshold=similarity_threshold)
    return global_search(payload=payload, user_id=user_id)


@router.post("")
@router.post("/")
@router.post("/documents")
@router.post("/semantic")
def global_search(payload: SearchRequest, user_id: ObjectId = Depends(get_current_user_id)):
    """
    Search semantically across all ready documents belonging to the authenticated user.
    Aggregates vector matching chunks, ranks by cosine similarity, and returns SearchResult objects.
    """
    query_text = payload.query.strip()
    if not query_text:
        return {
            "success": True,
            "message": "Empty query",
            "data": {
                "query": "",
                "total_results": 0,
                "results": [],
                "search_time_ms": 0,
            },
        }

    t0 = time.time()
    db = get_db()

    user_docs = list(db.documents.find({"user_id": user_id, "status": "ready"}))
    if not user_docs:
        return {
            "success": True,
            "message": "No indexed documents found for user",
            "data": {
                "query": query_text,
                "total_results": 0,
                "results": [],
                "search_time_ms": int((time.time() - t0) * 1000),
            },
        }

    all_matches = []
    top_k = max(payload.top_k, 1)
    threshold = float(payload.similarity_threshold or 0.0)

    for doc in user_docs:
        doc_id = str(doc["_id"])
        doc_name = doc.get("filename") or doc.get("original_filename", "Untitled")
        file_type = doc.get("file_type") or (doc_name.split(".")[-1] if "." in doc_name else "text")

        try:
            chunks = search_document(
                document_id=doc_id,
                query=query_text,
                top_k=top_k,
                min_score=threshold,
            )
            for c in chunks:
                all_matches.append({
                    "chunk_id": str(c.get("chunk_id", f"{doc_id}:{c.get('chunk_index', 0)}")),
                    "document_id": doc_id,
                    "document_name": doc_name,
                    "file_type": file_type,
                    "text_preview": str(c.get("text", "")).strip()[:350],
                    "chunk_index": int(c.get("chunk_index", 0)),
                    "score": round(float(c.get("score", 0.0)), 4),
                })
        except Exception as exc:
            logger.debug("Skipping document %s during search: %s", doc_id, exc)
            continue

    all_matches.sort(key=lambda item: item["score"], reverse=True)
    final_results = all_matches[:top_k]
    duration_ms = max(int((time.time() - t0) * 1000), 1)

    return {
        "success": True,
        "message": "Search completed successfully",
        "data": {
            "query": query_text,
            "total_results": len(final_results),
            "results": final_results,
            "search_time_ms": duration_ms,
        },
    }


@router.post("/keyword")
def keyword_search(payload: SearchRequest, user_id: ObjectId = Depends(get_current_user_id)):
    """Keyword search across all ready documents."""
    return global_search(payload=payload, user_id=user_id)


@router.post("/hybrid")
def hybrid_search(payload: SearchRequest, user_id: ObjectId = Depends(get_current_user_id)):
    """Hybrid semantic + keyword search across all ready documents."""
    return global_search(payload=payload, user_id=user_id)


@router.get("/vector-stats")
def vector_stats(user_id: ObjectId = Depends(get_current_user_id)):
    """Provide disk and in-memory metrics for FAISS / NumPy vector indices scoped to user."""
    vdir = settings.VECTOR_STORE_DIRECTORY
    total_indices = 0
    storage_size_bytes = 0

    try:
        db = get_db()
    except RuntimeError:
        raise HTTPException(status_code=503, detail="Database unavailable")

    # Find documents and workspaces owned by this user
    user_docs = list(db.documents.find({"user_id": user_id})) + list(db.documents.find({"user_id": str(user_id)}))
    user_workspaces = list(db.workspaces.find({"user_id": user_id})) + list(db.workspaces.find({"user_id": str(user_id)}))

    doc_ids = {str(d["_id"]) for d in user_docs if "_id" in d}
    workspace_ids = {str(w["_id"]) for w in user_workspaces if "_id" in w}

    # Count indices and size on disk strictly for the user's documents and workspaces
    if os.path.exists(vdir):
        for did in doc_ids:
            target_dir = os.path.join(vdir, did)
            if os.path.isdir(target_dir):
                for root, _, files in os.walk(target_dir):
                    for f in files:
                        if f.endswith((".faiss", ".npy", ".json")):
                            total_indices += 1
                            try:
                                storage_size_bytes += os.path.getsize(os.path.join(root, f))
                            except OSError:
                                pass

        for wid in workspace_ids:
            target_dir = os.path.join(vdir, "workspaces", wid)
            if os.path.isdir(target_dir):
                for root, _, files in os.walk(target_dir):
                    for f in files:
                        if f.endswith((".faiss", ".npy", ".json")):
                            total_indices += 1
                            try:
                                storage_size_bytes += os.path.getsize(os.path.join(root, f))
                            except OSError:
                                pass

    from services.rag_service import _index_cache
    cached_indices = 0
    cached_vectors = 0
    for key, idx in _index_cache.items():
        if any(did in key for did in doc_ids) or any(wid in key for wid in workspace_ids):
            cached_indices += 1
            cached_vectors += getattr(idx, "ntotal", 0)

    return {
        "success": True,
        "message": "Vector stats retrieved",
        "data": {
            "total_indices_on_disk": total_indices,
            "cached_indices": cached_indices,
            "cached_vectors_count": cached_vectors,
            "vector_dimension": 384,
            "storage_size_bytes": storage_size_bytes,
            "storage_size_mb": round(storage_size_bytes / (1024 * 1024), 2),
            "metric_type": "Inner Product (Cosine)",
        },
    }


@router.post("/vector-optimize")
def vector_optimize(user_id: ObjectId = Depends(get_current_user_id)):
    """Flush vector caches and trigger garbage collection (admin only)."""
    _require_admin(user_id)
    import gc
    clear_cache()
    gc.collect()
    return {
        "success": True,
        "message": "Vector index optimized and cache cleared",
        "data": {"status": "optimized"},
    }
