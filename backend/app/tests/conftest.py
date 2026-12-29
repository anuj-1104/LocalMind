import os
import sys
import hashlib
import numpy as np
import pytest

# Ensure backend/app root is at the head of sys.path
app_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if app_root not in sys.path:
    sys.path.insert(0, app_root)


class DeterministicMockTokenizer:
    def __call__(self, text, add_special_tokens=False):
        words = text.split()
        return {"input_ids": list(range(max(1, len(words))))}


class DeterministicMockEmbedder:
    def __init__(self, dim=384):
        self.dim = dim
        self.max_seq_length = 256
        self._tok = DeterministicMockTokenizer()

    @property
    def tokenizer(self):
        return self._tok

    def encode(self, texts, batch_size=64, convert_to_numpy=True, show_progress_bar=False, **kwargs):
        if isinstance(texts, str):
            texts = [texts]
        vecs = []
        for t in texts:
            words = [w.lower() for w in t.split() if w.strip()]
            v = np.zeros(self.dim, dtype="float32")
            if not words:
                v[0] = 1.0
            else:
                for w in words:
                    seed = int(hashlib.md5(w.encode("utf-8")).hexdigest()[:8], 16)
                    rng = np.random.RandomState(seed)
                    v += rng.randn(self.dim).astype("float32")
            norm = np.linalg.norm(v)
            if norm > 0:
                v = v / norm
            vecs.append(v)
        return np.vstack(vecs) if convert_to_numpy else vecs


@pytest.fixture(autouse=True)
def ensure_test_embedder(monkeypatch):
    import services.rag_service as rag
    try:
        rag.get_embedder()
    except Exception:
        # HuggingFace weights not cached locally in this environment;
        # provide deterministic offline test embedder
        mock_embedder = DeterministicMockEmbedder()
        monkeypatch.setattr(rag, "_embedder", mock_embedder)
        monkeypatch.setattr(rag, "get_embedder", lambda: mock_embedder)
        monkeypatch.setattr(rag, "_get_tokenizer", lambda: mock_embedder.tokenizer)
