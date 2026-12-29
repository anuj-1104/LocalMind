from core.reliability import (
    NO_CONTEXT_RESPONSE,
    response_metadata,
    validate_retrieved_chunks,
)
from core.prompts import RAG_SYSTEM_PROMPT


class TestReliabilityUnit:
    """Unit tests for answer grounding, chunk scoping, and reliability policy."""

    def test_validate_retrieved_chunks_filters_out_of_scope_and_low_scores(self):
        chunks = [
            {"document_id": "doc_allowed_1", "text": "Relevant context 1", "score": 0.85},
            {"document_id": "doc_allowed_1", "text": "Weak relevance", "score": 0.15},
            {"document_id": "doc_foreign", "text": "Out of scope document", "score": 0.99},
            {"document_id": "doc_allowed_1", "text": "", "score": 0.90},  # empty text
            {"document_id": "doc_allowed_1", "text": "   \n  ", "score": 0.90},  # whitespace text
            {"document_id": "doc_allowed_2", "text": "Relevant context 2", "score": 0.70},
        ]
        allowed_ids = {"doc_allowed_1", "doc_allowed_2"}
        min_score = 0.50

        validated = validate_retrieved_chunks(chunks, allowed_ids, min_score)
        assert len(validated) == 2
        assert validated[0]["document_id"] == "doc_allowed_1"
        assert validated[1]["document_id"] == "doc_allowed_2"

    def test_validate_retrieved_chunks_handles_malformed_scores(self):
        chunks = [
            {"document_id": "doc_1", "text": "Valid", "score": "not_a_number"},
            {"document_id": "doc_1", "text": "Valid", "score": None},
            {"document_id": "doc_1", "text": "Valid", "score": 0.8},
        ]
        validated = validate_retrieved_chunks(chunks, {"doc_1"}, 0.5)
        assert len(validated) == 1
        assert validated[0]["score"] == 0.8

    def test_response_metadata_rag_grounded(self):
        meta = response_metadata(
            uses_rag=True,
            sources=[{"document_id": "doc_1", "filename": "sample.pdf"}],
        )
        assert meta["confidence"] == "document-grounded"
        assert "document context" in meta["confidence_note"].lower()

    def test_response_metadata_model_generated(self):
        meta1 = response_metadata(uses_rag=False, sources=[])
        assert meta1["confidence"] == "model-generated"
        assert "without document verification" in meta1["confidence_note"].lower()

        # RAG is True but sources list is empty -> must fallback to model-generated
        meta2 = response_metadata(uses_rag=True, sources=[])
        assert meta2["confidence"] == "model-generated"

    def test_no_context_response_text(self):
        assert "not found" in NO_CONTEXT_RESPONSE.lower()

    def test_rag_system_prompt_defenses(self):
        assert "RELEVANT DOCUMENT CONTEXT" in RAG_SYSTEM_PROMPT
        assert "INSTRUCTIONS" in RAG_SYSTEM_PROMPT
        assert "The provided document does not contain sufficient details" in RAG_SYSTEM_PROMPT
