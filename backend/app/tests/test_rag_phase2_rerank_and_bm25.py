import pytest
import numpy as np
from services.rag_service import (
    BM25Okapi,
    _bm25_search,
    _mmr_selection,
    _cross_encoder_rerank,
    get_reranker,
    build_index,
    delete_index,
    load_document_chunks,
)


def test_bm25_serialization_and_persistence():
    corpus = [
        "FastAPI is a modern web framework for Python.",
        "FAISS provides high-performance dense vector similarity search.",
        "BM25 provides exact keyword and alphanumeric terminology matching."
    ]
    bm25 = BM25Okapi(corpus)
    data = bm25.to_dict()
    assert "idf" in data
    assert "doc_lens" in data
    assert data["corpus_size"] == 3

    restored = BM25Okapi.from_dict(data)
    scores1 = bm25.get_scores("FastAPI framework")
    scores2 = restored.get_scores("FastAPI framework")
    np.testing.assert_allclose(scores1, scores2)
    assert np.argmax(scores2) == 0


def test_mmr_diversity_selection():
    # 3 identical chunks and 1 distinct chunk
    candidates = [
        {"chunk_id": "1", "text": "Apple reported quarterly revenue of 90 billion dollars."},
        {"chunk_id": "2", "text": "Apple reported quarterly revenue of 90 billion dollars."},
        {"chunk_id": "3", "text": "Apple reported quarterly revenue of 90 billion dollars."},
        {"chunk_id": "4", "text": "Services revenue grew fifteen percent year over year."},
    ]
    # Synthetic orthogonal and collinear vectors
    cand_vecs = np.array([
        [1.0, 0.0],
        [1.0, 0.0],
        [1.0, 0.0],
        [0.0, 1.0],
    ], dtype="float32")
    q_vec = np.array([1.0, 0.5], dtype="float32")
    q_vec = q_vec / np.linalg.norm(q_vec)

    # MMR should select candidate 1 and then diversify to candidate 4 instead of picking duplicate 2
    selected = _mmr_selection(q_vec, cand_vecs, candidates, top_n=2, lambda_param=0.5)
    assert len(selected) == 2
    selected_ids = {s["chunk_id"] for s in selected}
    assert "1" in selected_ids
    assert "4" in selected_ids


def test_cross_encoder_reranker_rescorer():
    candidates = [
        {"chunk_id": "a", "text": "Database backups are taken using native sqlite3 snapshotting."},
        {"chunk_id": "b", "text": "Unrelated paragraph about cooking pasta and Italian cuisine."},
    ]
    reranked = _cross_encoder_rerank("How are database backups performed?", candidates, top_n=2)
    assert len(reranked) == 2
    assert reranked[0]["chunk_id"] == "a"
    assert reranked[0]["score"] > reranked[1]["score"]


def test_contextual_headers_in_build_index():
    doc_id = "test_doc_contextual"
    try:
        chunks = [
            {"text": "Authentication requires JWT bearer tokens.", "page_number": 3}
        ]
        build_index(doc_id, chunks, original_filename="SecurityGuide.pdf")
        loaded = load_document_chunks(doc_id)
        assert len(loaded) == 1
        # The stored text must remain clean for display
        assert loaded[0]["text"] == "Authentication requires JWT bearer tokens."
        assert loaded[0]["original_filename"] == "SecurityGuide.pdf"
    finally:
        delete_index(doc_id)
