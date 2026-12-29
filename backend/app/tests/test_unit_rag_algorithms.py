import pytest
import numpy as np
from services.rag_service import (
    _split_sentences,
    chunk_text,
    _meaningful_terms,
    BM25Okapi,
    NumpyFlatIP,
    _normalize,
    _normalize_similarity,
    _bm25_search,
    _reciprocal_rank_fusion,
    _rerank_candidates,
)


class TestRAGAlgorithmsUnit:
    """Isolated unit tests for mathematical and algorithmic components in RAG pipeline."""

    # -------------------------------------------------------------------------
    # 1. Sentence splitting
    # -------------------------------------------------------------------------
    def test_split_sentences_basic(self):
        text = "Hello world. This is test two! And a question?"
        sents = _split_sentences(text)
        assert len(sents) == 3
        assert sents[0] == "Hello world."
        assert sents[1] == "This is test two!"
        assert sents[2] == "And a question?"

    def test_split_sentences_empty_or_whitespace(self):
        assert _split_sentences("") == []
        assert _split_sentences("   \n\t  ") == []
        assert _split_sentences(None) == []

    def test_split_sentences_long_runon_sentence(self):
        # A single continuous sentence of 500 words should be split into 300-word blocks
        words = [f"word{i}" for i in range(500)]
        long_sent = " ".join(words) + "."
        sents = _split_sentences(long_sent)
        assert len(sents) == 2
        assert len(sents[0].split()) == 300
        assert len(sents[1].split()) == 200

    # -------------------------------------------------------------------------
    # 2. Text Chunking
    # -------------------------------------------------------------------------
    def test_chunk_text_empty(self):
        assert chunk_text("") == []
        assert chunk_text("   ") == []
        assert chunk_text(None) == []

    def test_chunk_text_small_document(self):
        short = "This is a single short sentence that easily fits in one chunk."
        chunks = chunk_text(short, chunk_size=100, overlap=20)
        assert len(chunks) == 1
        assert chunks[0] == short

    def test_chunk_text_sliding_window_and_overlap(self):
        # Build sentences that exceed chunk_size
        sentence_a = "First sentence has five words."
        sentence_b = "Second sentence has five words."
        sentence_c = "Third sentence has five words."
        sentence_d = "Fourth sentence has five words."
        full_text = f"{sentence_a} {sentence_b} {sentence_c} {sentence_d}"

        # chunk_size=12 words, overlap=5 words
        chunks = chunk_text(full_text, chunk_size=12, overlap=5)
        assert len(chunks) >= 2
        for c in chunks:
            assert len(c.split()) > 0

    def test_chunk_text_overlap_greater_than_chunk_size(self):
        text = "Alpha beta gamma delta epsilon zeta eta theta iota kappa lambda."
        # Overlap (50) >= chunk_size (10) -> should be capped to chunk_size // 4 without error
        chunks = chunk_text(text, chunk_size=10, overlap=50)
        assert len(chunks) >= 1

    # -------------------------------------------------------------------------
    # 3. Vector Normalization & NumpyFlatIP Index
    # -------------------------------------------------------------------------
    def test_normalize_l2_unit_length(self):
        vecs = np.array([[3.0, 4.0], [1.0, 1.0], [0.0, 5.0]], dtype="float32")
        normed = _normalize(vecs)

        # Check each vector has norm approximately 1.0
        norms = np.linalg.norm(normed, axis=1)
        for n in norms:
            assert pytest.approx(n, abs=1e-5) == 1.0

    def test_normalize_zero_vector_graceful(self):
        zero_vec = np.zeros((1, 4), dtype="float32")
        normed = _normalize(zero_vec)
        assert not np.isnan(normed).any()
        assert not np.isinf(normed).any()

    def test_numpy_flat_ip_lifecycle(self):
        dim = 4
        index = NumpyFlatIP(dim)
        assert index.ntotal == 0

        # Empty search returns empty array
        q_empty = np.array([[1.0, 0.0, 0.0, 0.0]], dtype="float32")
        scores, idxs = index.search(q_empty, k=5)
        assert scores.shape == (1, 0)
        assert idxs.shape == (1, 0)

        # Add 3 orthogonal vectors
        v1 = np.array([1.0, 0.0, 0.0, 0.0], dtype="float32")
        v2 = np.array([0.0, 1.0, 0.0, 0.0], dtype="float32")
        v3 = np.array([0.0, 0.0, 1.0, 0.0], dtype="float32")
        index.add(np.array([v1, v2, v3]))

        assert index.ntotal == 3

        # Search for vector closest to v1
        q = np.array([[0.9, 0.1, 0.0, 0.0]], dtype="float32")
        scores, idxs = index.search(q, k=2)

        # Closest vector should be index 0 (v1)
        assert idxs[0][0] == 0
        assert scores[0][0] > scores[0][1]

        # Reconstruct vectors
        reconstructed = index.reconstruct_n(0, 2)
        assert len(reconstructed) == 2
        np.testing.assert_allclose(reconstructed[0], v1)

    def test_normalize_similarity_numpy_passthrough(self):
        index = NumpyFlatIP(4)
        score = 0.85
        assert _normalize_similarity(index, score) == 0.85

    # -------------------------------------------------------------------------
    # 4. Tokenization & Okapi BM25 Lexical Ranking
    # -------------------------------------------------------------------------
    def test_meaningful_terms_stopword_removal(self):
        text = "What is the primary architecture of LocalMind AI and its database?"
        terms = _meaningful_terms(text)
        # 'what', 'is', 'the', 'of', 'and', 'its' should be eliminated by stopwords
        assert "what" not in terms
        assert "is" not in terms
        assert "the" not in terms
        assert "architecture" in terms
        assert "localmind" in terms
        assert "ai" in terms
        assert "database" in terms

    def test_bm25_okapi_scoring_and_ranking(self):
        corpus = [
            "Convolutional neural networks are specialized for visual image processing and recognition.",
            "Recurrent neural networks and transformers are designed for natural language processing.",
            "SQLite is a serverless embedded relational database engine running on disk.",
        ]
        bm25 = BM25Okapi(corpus)
        assert bm25.corpus_size == 3

        # Query targeting document 0 (vision / convolutional)
        q1 = "convolutional visual recognition"
        scores1 = bm25.get_scores(q1)
        assert scores1[0] > scores1[1]
        assert scores1[0] > scores1[2]

        # Query targeting document 2 (SQLite database)
        q2 = "sqlite database engine"
        scores2 = bm25.get_scores(q2)
        assert scores2[2] > scores2[0]
        assert scores2[2] > scores2[1]

    def test_bm25_empty_and_unseen_queries(self):
        corpus = ["Apple banana orange fruit salad.", "Machine learning algorithms."]
        bm25 = BM25Okapi(corpus)

        # Empty query
        zero_scores = bm25.get_scores("")
        np.testing.assert_allclose(zero_scores, [0.0, 0.0])

        # Query with words absent from corpus
        unseen_scores = bm25.get_scores("xenon krypton argon")
        np.testing.assert_allclose(unseen_scores, [0.0, 0.0])

    def test_bm25_search_filtering(self):
        chunks = [
            {"chunk_id": "c1", "text": "FastAPI is a modern web framework for Python."},
            {"chunk_id": "c2", "text": "Cooking pasta requires boiling salted water."},
        ]
        results = _bm25_search(chunks, "Python FastAPI framework", top_k=5)
        assert len(results) >= 1
        assert results[0]["chunk_id"] == "c1"
        assert "bm25_score" in results[0]
        assert "bm25_norm" in results[0]

    # -------------------------------------------------------------------------
    # 5. Reciprocal Rank Fusion (RRF)
    # -------------------------------------------------------------------------
    def test_reciprocal_rank_fusion_blending(self):
        dense_results = [
            {"chunk_id": "c1", "text": "Document 1"},
            {"chunk_id": "c2", "text": "Document 2"},
            {"chunk_id": "c3", "text": "Document 3"},
        ]
        bm25_results = [
            {"chunk_id": "c2", "text": "Document 2"},  # rank 0 in BM25
            {"chunk_id": "c4", "text": "Document 4"},  # rank 1 in BM25
            {"chunk_id": "c1", "text": "Document 1"},  # rank 2 in BM25
        ]

        fused = _reciprocal_rank_fusion(
            dense_results, bm25_results, rrf_k=60, top_candidates=3
        )
        assert len(fused) == 3
        # Both c1 and c2 appear in both lists, so their fused scores should be highest
        top_ids = [c["chunk_id"] for c in fused]
        assert "c1" in top_ids[:2]
        assert "c2" in top_ids[:2]

        # Verify scores are strictly ordered descending
        scores = [c["rrf_score"] for c in fused]
        assert scores == sorted(scores, reverse=True)

    def test_reciprocal_rank_fusion_empty_inputs(self):
        assert _reciprocal_rank_fusion([], []) == []

        dense_only = [{"chunk_id": "c1", "text": "Solo dense"}]
        fused = _reciprocal_rank_fusion(dense_only, [])
        assert len(fused) == 1
        assert fused[0]["chunk_id"] == "c1"
        assert fused[0]["rrf_score"] == pytest.approx(1.0 / 61.0, abs=1e-5)

    # -------------------------------------------------------------------------
    # 6. Rerank Candidates Edge Cases
    # -------------------------------------------------------------------------
    def test_rerank_candidates_empty_and_single(self):
        assert _rerank_candidates("query", []) == []

        # Regression: a stale/high `score` on the input must NOT let an unrelated
        # single candidate bypass rescoring. Single candidates use the identical
        # bi-encoder + lexical semantics as multiple candidates.
        unrelated = [{"chunk_id": "c1", "text": "Single chunk", "score": 0.85}]
        assert _rerank_candidates("query", unrelated, min_score=0.5) == []

        # A genuinely relevant single candidate survives rescoring.
        relevant = [{"chunk_id": "c2", "text": "query query query", "score": 0.0}]
        res = _rerank_candidates("query", relevant, min_score=0.5)
        assert len(res) == 1
        assert res[0]["chunk_id"] == "c2"

        # Threshold direction is still enforced for single candidates: a floor
        # just above the earned score must reject it (not silently pass through).
        earned = float(res[0]["score"])
        assert _rerank_candidates("query", relevant, min_score=earned + 0.01) == []
