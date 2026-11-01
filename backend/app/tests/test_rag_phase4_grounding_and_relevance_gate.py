"""Unit tests for RAG Phase 4: Grounding, Relevance Gate, and Citation Sanitization."""
import pytest
from unittest.mock import patch, MagicMock

from core.reliability import (
    validate_and_sanitize_citations,
    pack_context_with_budget,
    get_grounding_confidence,
)
from services import rag_service
from config import settings


def test_validate_and_sanitize_citations_bounds():
    text = "According to [1], the system is fast. However, [4] claims otherwise, while [2] confirms."
    # Only 2 chunks exist
    sanitized = validate_and_sanitize_citations(text, max_chunk_index=2)
    assert "[1]" in sanitized
    assert "[2]" in sanitized
    assert "[4]" not in sanitized
    assert "However,  claims otherwise" in sanitized or "However, claims otherwise" in sanitized


def test_validate_and_sanitize_citations_zero_chunks():
    text = "System details [1] and [2]."
    sanitized = validate_and_sanitize_citations(text, max_chunk_index=0)
    assert "[1]" not in sanitized
    assert "[2]" not in sanitized
    assert "System details  and ." in sanitized


def test_get_grounding_confidence():
    assert get_grounding_confidence([]) == "none"
    assert get_grounding_confidence([{"score": 0.85}]) == "high"
    assert get_grounding_confidence([{"cross_score": 0.55}]) == "medium"
    assert get_grounding_confidence([{"score": 0.20}]) == "low"
    assert get_grounding_confidence([{"rerank_score": 0.72}, {"score": 0.10}]) == "high"


def test_pack_context_with_budget():
    chunks = [
        {"document_id": "d1", "original_filename": "doc1.txt", "page_number": 1, "text": "First chunk content"},
        {"document_id": "d1", "original_filename": "doc1.txt", "page_number": 2, "text": "Second chunk content"},
        {"document_id": "d1", "original_filename": "doc1.txt", "page_number": 3, "text": "Third chunk content"},
    ]
    packed, budgeted = pack_context_with_budget(chunks, max_tokens=1000)
    assert len(budgeted) == 3
    # Check that [1] is at the start and [2] or [3] positioned according to lost-in-the-middle
    assert "[1] Source: doc1.txt (Page 1)" in packed
    assert "First chunk content" in packed


def test_relevance_gate_abstains_on_weak_matches():
    """Verify that relevance gate returns empty list when all candidates are below threshold."""
    weak_candidates = [
        {"chunk_id": "c1", "text": "Irrelevant chunk text", "score": 0.12}
    ]
    with patch.object(rag_service, "_bm25_search", return_value=[]), \
         patch.object(rag_service, "_reciprocal_rank_fusion", return_value=weak_candidates), \
         patch.object(rag_service, "_cross_encoder_rerank", return_value=[]), \
         patch.object(settings, "RAG_RELEVANCE_GATE_ENABLED", True):

        res = rag_service._merge_hybrid(
            vector_results=weak_candidates,
            chunks=weak_candidates,
            query="unrelated search",
            top_k=5,
            min_score=0.40,
            allow_fallback=True,
        )
        assert res == [], "Relevance Gate must abstain and return empty list on sub-threshold candidates"
