from unittest.mock import patch, MagicMock
from bson import ObjectId

from core.reliability import (
    validate_retrieved_chunks,
    NO_CONTEXT_RESPONSE,
)
from services import rag_service
from services.langchain_service import langchain_service


class TestRetrievalValidationAndIsolation:
    """Rigorous tests for retrieval validation floor, workspace isolation, and abstention."""

    def test_validate_retrieved_chunks_filters_below_threshold(self):
        chunks = [
            {"document_id": "doc1", "text": "Valid relevant evidence.", "score": 0.45},
            {"document_id": "doc1", "text": "Irrelevant noise text.", "score": 0.22},
            {"document_id": "doc1", "text": "Marginal text.", "score": 0.29},
        ]
        # At threshold 0.30, only chunk with score 0.45 should pass
        validated = validate_retrieved_chunks(chunks, allowed_document_ids={"doc1"}, min_score=0.30)
        assert len(validated) == 1
        assert validated[0]["text"] == "Valid relevant evidence."
        assert validated[0]["score"] == 0.45

    def test_validate_retrieved_chunks_enforces_workspace_doc_isolation(self):
        chunks = [
            {"document_id": "workspace_a_doc", "text": "Confidential financial report.", "score": 0.85},
            {"document_id": "workspace_b_doc", "text": "Public project notes.", "score": 0.90},
        ]
        # Query in Workspace A must strictly reject Workspace B document
        validated = validate_retrieved_chunks(chunks, allowed_document_ids={"workspace_a_doc"}, min_score=0.30)
        assert len(validated) == 1
        assert validated[0]["document_id"] == "workspace_a_doc"
        assert "Public project notes." not in [c["text"] for c in validated]

    def test_validate_retrieved_chunks_rejects_empty_and_sampled_chunks(self):
        chunks = [
            {"document_id": "doc1", "text": "", "score": 0.95},
            {"document_id": "doc1", "text": "   \n\t ", "score": 0.80},
            {"document_id": "doc1", "text": "Sampled text", "score": None, "sampled": True},
        ]
        validated = validate_retrieved_chunks(chunks, allowed_document_ids={"doc1"}, min_score=0.30)
        assert validated == []

    def test_search_document_defaults_to_no_unforced_fallback(self):
        """When candidates are below min_score, search_document must NOT force top-2 candidates."""
        with patch.object(rag_service, "_paths", return_value=("mock_idx.faiss", "mock_chunks.json")), \
             patch("os.path.exists", return_value=True), \
             patch.object(rag_service, "_read_chunks", return_value=[
                 {"chunk_id": "d1:0", "document_id": "d1", "text": "Some text", "score": 0.15}
             ]), \
             patch.object(rag_service, "_load_index"), \
             patch.object(rag_service, "_vector_search", return_value=[
                 {"chunk_id": "d1:0", "document_id": "d1", "text": "Some text", "score": 0.15}
             ]), \
             patch.object(rag_service, "_bm25_search", return_value=[]), \
             patch.object(rag_service, "_reciprocal_rank_fusion", return_value=[
                 {"chunk_id": "d1:0", "document_id": "d1", "text": "Some text", "score": 0.15}
             ]), \
             patch.object(rag_service, "_rerank_candidates", return_value=[]):
            
            results = rag_service.search_document("d1", "unrelated query", min_score=0.30)
            assert results == [], "Sub-threshold query must return empty list, not forced fallback"

    def test_search_workspace_defaults_to_no_unforced_fallback(self):
        """When candidates in workspace are below min_score, search_workspace must return empty."""
        with patch.object(rag_service, "_workspace_paths", return_value=("mock_idx.faiss", "mock_chunks.json")), \
             patch("os.path.exists", return_value=True), \
             patch.object(rag_service, "_read_chunks", return_value=[
                 {"chunk_id": "d1:0", "document_id": "d1", "text": "Irrelevant text", "score": 0.18}
             ]), \
             patch.object(rag_service, "_load_index"), \
             patch.object(rag_service, "_vector_search_scoped", return_value=[
                 {"chunk_id": "d1:0", "document_id": "d1", "text": "Irrelevant text", "score": 0.18}
             ]), \
             patch.object(rag_service, "_merge_hybrid", return_value=[]):
            
            results = rag_service.search_workspace("ws1", "unrelated query", min_score=0.30)
            assert results == [], "Workspace search must not force sub-threshold chunks"

    def test_langchain_service_abstains_when_no_valid_chunks(self):
        """LangChain ask_document_rag must abstain with NO_CONTEXT_RESPONSE when chunks fail threshold."""
        with patch("services.langchain_service.search_document", return_value=[
            {"document_id": "d1", "text": "Below threshold text", "score": 0.22}
        ]):
            res = langchain_service.ask_document_rag("d1", "baking bread query")
            assert res["answer"] == NO_CONTEXT_RESPONSE
            assert res["sources"] == []

    def test_langchain_workspace_enforces_workspace_isolation(self):
        """LangChain ask_workspace_rag must reject chunks from foreign workspaces."""
        with patch("services.langchain_service.get_db") as mock_get_db, \
             patch("services.langchain_service.search_workspace", return_value=[
                 {"document_id": "foreign_doc_id", "text": "Leaked data", "score": 0.85}
             ]):
            mock_db = MagicMock()
            mock_db.workspaces.find_one.return_value = {"_id": ObjectId(), "document_ids": ["allowed_doc_id"]}
            mock_get_db.return_value = mock_db

            res = langchain_service.ask_workspace_rag(str(ObjectId()), "some query")
            assert res["answer"] == NO_CONTEXT_RESPONSE
            assert res["sources"] == []
