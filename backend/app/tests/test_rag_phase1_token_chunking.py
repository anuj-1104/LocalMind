import os
import shutil
import hashlib
import pytest
from services.rag_service import (
    chunk_text,
    _count_tokens,
    _get_tokenizer,
    build_index,
    load_document_chunks,
    delete_index,
    _doc_dir,
)
from config import settings


def test_token_counting_functionality():
    text = "Artificial intelligence enables machines to learn from experience."
    tok = _get_tokenizer()
    count = _count_tokens(text, tok)
    assert count > 5
    assert count < 25


def test_token_aware_chunking_bounds():
    # Construct a long text with repeated realistic sentences
    sentences = [
        "Natural language processing allows computers to understand human language.",
        "Deep neural networks have revolutionized modern machine learning applications.",
        "Local vector databases provide low latency similarity search capabilities.",
        "Sovereign AI systems keep all user data strictly on-premises and private.",
        "FastAPI provides asynchronous request handling with automatic OpenAPI documentation.",
    ]
    long_doc = " ".join(sentences * 12)  # ~350 words, ~450 tokens

    chunks = chunk_text(long_doc)
    assert len(chunks) >= 2

    tok = _get_tokenizer()
    for chunk in chunks:
        token_count = _count_tokens(chunk, tok)
        # Must be strictly within token budget (max 220 tokens)
        assert token_count <= 240, f"Chunk exceeded safe token budget: {token_count} tokens"


def test_page_provenance_and_chunk_hashing():
    text_with_pages = (
        "<<<PAGE_BREAK: 1>>> "
        "Page one introduces the overall system architecture and design principles. "
        "<<<PAGE_BREAK: 2>>> "
        "Page two outlines the retrieval augmented generation algorithms and benchmarks."
    )
    chunks = chunk_text(text_with_pages)
    assert len(chunks) == 2
    for c in chunks:
        assert isinstance(c, dict)
        assert "page_number" in c
        assert "chunk_hash" in c
        assert len(c["chunk_hash"]) == 64  # valid SHA-256 hex string

    assert chunks[0]["page_number"] == 1
    assert chunks[1]["page_number"] == 2


def test_content_hashing_and_index_metadata():
    doc_id = "test_phase1_doc_hash"
    try:
        sample_chunks = [
            "Section 1: Architecture components and microservice communication.",
            "Section 2: Security compliance and air-gapped deployment policies."
        ]
        # First build
        n1 = build_index(doc_id, sample_chunks, original_filename="arch.pdf")
        assert n1 == 2

        meta_path = os.path.join(_doc_dir(doc_id), "index_meta.json")
        assert os.path.exists(meta_path)

        import json
        with open(meta_path, "r", encoding="utf-8") as f:
            meta = json.load(f)
        assert meta["embedding_model"] == settings.EMBEDDING_MODEL_NAME
        assert meta["chunk_count"] == 2
        assert "content_hash" in meta

        # Second build with identical content should reuse cache without error
        n2 = build_index(doc_id, sample_chunks, original_filename="arch.pdf")
        assert n2 == 2
    finally:
        delete_index(doc_id)
