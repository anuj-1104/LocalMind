"""Unit tests for RAG Phase 5: Scalable Vector Storage, HNSW, and Retrieval Result Caching."""
import pytest
from unittest.mock import patch, MagicMock

from services import rag_service
from services import document_service
from config import settings


def test_create_index_flat_vs_hnsw():
    dim = 384
    # Below threshold: returns Flat
    idx_flat = rag_service._create_index(dim, chunk_count=100)
    assert idx_flat is not None

    # Above threshold: attempts HNSW
    with patch.object(settings, "RAG_HNSW_THRESHOLD", 500):
        idx_hnsw = rag_service._create_index(dim, chunk_count=1000)
        assert idx_hnsw is not None


def test_retrieval_result_caching():
    rag_service.clear_cache()
    mock_chunks = [
        {"chunk_id": "c1", "document_id": "d1", "text": "Cached document content", "score": 0.88}
    ]
    with patch.object(rag_service, "_paths", return_value=("mock_idx.faiss", "mock_chunks.json")), \
         patch("os.path.exists", return_value=True), \
         patch("os.path.getmtime", return_value=12345.0), \
         patch.object(rag_service, "_read_chunks", return_value=mock_chunks), \
         patch.object(rag_service, "_load_index"), \
         patch.object(rag_service, "_vector_search", return_value=mock_chunks), \
         patch.object(rag_service, "_bm25_search", return_value=mock_chunks), \
         patch.object(rag_service, "_reciprocal_rank_fusion", return_value=mock_chunks), \
         patch.object(rag_service, "_cross_encoder_rerank", return_value=mock_chunks):

        # First call: populates cache
        res1 = rag_service.search_document("d1", "test query", top_k=5, min_score=0.3)
        assert len(res1) == 1
        assert res1[0]["chunk_id"] == "c1"

        # Check retrieval cache has an entry
        assert len(rag_service._retrieval_cache) >= 1

        # Second call: served from cache even if _vector_search would fail
        with patch.object(rag_service, "_vector_search", side_effect=RuntimeError("Should use cache")):
            res2 = rag_service.search_document("d1", "test query", top_k=5, min_score=0.3)
            assert len(res2) == 1
            assert res2[0]["chunk_id"] == "c1"

    # clear_cache clears the retrieval cache
    rag_service.clear_cache()
    assert len(rag_service._retrieval_cache) == 0


def test_pdf_table_formatting():
    """Verify that document_service has table-aware extraction capabilities."""
    assert hasattr(document_service, "extract_text_from_pdf")
    # Verify docx table formatting produces markdown table
    class MockCell:
        def __init__(self, text):
            self.text = text

    class MockRow:
        def __init__(self, cells):
            self.cells = [MockCell(c) for c in cells]

    class MockTable:
        def __init__(self):
            self.rows = [
                MockRow(["Header 1", "Header 2"]),
                MockRow(["Value A", "Value B"]),
            ]

    md = document_service._format_docx_table(MockTable())
    assert "| Header 1 | Header 2 |" in md
    assert "| --- | --- |" in md
    assert "| Value A | Value B |" in md
