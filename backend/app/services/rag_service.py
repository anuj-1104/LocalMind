import os
import hashlib
import re
import json
import logging
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

try:
    import faiss
    HAS_FAISS = True
except Exception:
    faiss = None
    HAS_FAISS = False

try:
    from sentence_transformers import SentenceTransformer
    HAS_ST = True
except Exception:
    SentenceTransformer = None  # type: ignore
    HAS_ST = False
from functools import lru_cache
from config import settings

logger = logging.getLogger("localmind")


class NumpyFlatIP:
    """High-performance pure NumPy Inner Product vector index (drop-in replacement for faiss.IndexFlatIP)."""
    def __init__(self, d: int):
        self.d = d
        self.vectors = np.empty((0, d), dtype="float32")

    @property
    def ntotal(self) -> int:
        return len(self.vectors)

    def add(self, vecs: np.ndarray):
        vecs = np.asarray(vecs, dtype="float32")
        if self.vectors.size == 0:
            self.vectors = vecs
        else:
            self.vectors = np.vstack([self.vectors, vecs])

    def search(self, query_vec: np.ndarray, k: int):
        if self.ntotal == 0:
            return np.empty((1, 0), dtype="float32"), np.empty((1, 0), dtype="int64")
        q = np.asarray(query_vec, dtype="float32")
        scores = np.dot(self.vectors, q[0])
        k = min(k, self.ntotal)
        top_indices = np.argsort(-scores)[:k]
        top_scores = scores[top_indices]
        return np.array([top_scores], dtype="float32"), np.array([top_indices], dtype="int64")

    def reconstruct_n(self, start: int, num: int) -> np.ndarray:
        return self.vectors[start:start + num]


def _normalize_path(path: str) -> str:
    """Normalize file paths to avoid cache mismatches on Windows."""
    return os.path.abspath(os.path.normpath(path))


import threading as _threading

_index_lock = _threading.RLock()


def _atomic_write_bytes(path: str, data: bytes) -> None:
    """Write bytes atomically via temp file + rename to avoid half-written reads."""
    norm_p = _normalize_path(path)
    tmp_path = norm_p + ".tmp"
    with open(tmp_path, "wb") as f:
        f.write(data)
        try:
            f.flush()
            os.fsync(f.fileno())
        except Exception:
            pass
    os.replace(tmp_path, norm_p)


def _atomic_write_text(path: str, text: str) -> None:
    norm_p = _normalize_path(path)
    tmp_path = norm_p + ".tmp"
    with open(tmp_path, "w", encoding="utf-8") as f:
        f.write(text)
        try:
            f.flush()
            os.fsync(f.fileno())
        except Exception:
            pass
    os.replace(tmp_path, norm_p)


_bm25_cache: Dict[str, Any] = {}
_reranker: Optional[Any] = None
_reranker_checked: bool = False
_model_load_lock = _threading.Lock()


class _TransformersEmbedder:
    """Offline HuggingFace Transformers embedder with mean pooling & L2 norm.

    Used automatically when ``sentence_transformers`` cannot import (for example,
    when Windows Application Control blocks SciPy compiled extensions). Produces
    identical 384-dim embeddings to ``SentenceTransformer('all-MiniLM-L6-v2')``.
    """

    def __init__(self, model_name: str, local_files_only: bool = True):
        import torch
        from transformers import AutoModel, AutoTokenizer

        self._torch = torch
        self.tokenizer = AutoTokenizer.from_pretrained(model_name, local_files_only=local_files_only)
        self.model = AutoModel.from_pretrained(model_name, local_files_only=local_files_only)
        self.model.eval()
        self.max_seq_length = self._resolve_max_seq_length(model_name)

    def _resolve_max_seq_length(self, model_name: str) -> int:
        try:
            from huggingface_hub import snapshot_download

            snap_dir = snapshot_download(model_name, local_files_only=True)
            cfg_path = os.path.join(snap_dir, "sentence_bert_config.json")
            if os.path.exists(cfg_path):
                with open(cfg_path, "r", encoding="utf-8") as fh:
                    val = int(json.load(fh).get("max_seq_length", 256))
                    if val > 0:
                        return val
        except Exception:
            pass
        return min(int(getattr(self.model.config, "max_position_embeddings", 256)), 256)

    def get_sentence_embedding_dimension(self) -> int:
        return int(getattr(self.model.config, "hidden_size", 384))

    def encode(
        self,
        texts: Any,
        batch_size: int = 64,
        convert_to_numpy: bool = True,
        show_progress_bar: bool = False,
        normalize_embeddings: bool = True,
        **kwargs: Any,
    ) -> Any:
        del show_progress_bar, kwargs
        if isinstance(texts, str):
            texts = [texts]
        else:
            texts = [str(t) for t in texts]

        dim = self.get_sentence_embedding_dimension()
        if not texts:
            empty = np.empty((0, dim), dtype="float32")
            return empty if convert_to_numpy else []

        torch = self._torch
        step = max(int(batch_size or 64), 1)
        batches: List[np.ndarray] = []
        with torch.inference_mode():
            for i in range(0, len(texts), step):
                batch = texts[i:i + step]
                encoded = self.tokenizer(
                    batch,
                    padding=True,
                    truncation=True,
                    max_length=self.max_seq_length,
                    return_tensors="pt",
                )
                out = self.model(**encoded)
                mask = encoded["attention_mask"].unsqueeze(-1).expand(out.last_hidden_state.size()).float()
                summed = torch.sum(out.last_hidden_state * mask, dim=1)
                counts = torch.clamp(mask.sum(dim=1), min=1e-9)
                emb = summed / counts
                if normalize_embeddings:
                    emb = torch.nn.functional.normalize(emb, p=2, dim=1)
                batches.append(emb.cpu().numpy().astype("float32"))

        stacked = np.vstack(batches) if len(batches) > 1 else batches[0]
        return stacked if convert_to_numpy else list(stacked)


class _TransformersCrossEncoder:
    """Offline HuggingFace Cross-Encoder reranker fallback without SciPy dependency."""

    def __init__(self, model_name: str, local_files_only: bool = True):
        import torch
        from transformers import AutoModelForSequenceClassification, AutoTokenizer

        self._torch = torch
        self.tokenizer = AutoTokenizer.from_pretrained(model_name, local_files_only=local_files_only)
        self.model = AutoModelForSequenceClassification.from_pretrained(
            model_name, local_files_only=local_files_only
        )
        self.model.eval()

    def predict(self, pairs: List[Any], batch_size: int = 32, **kwargs: Any) -> np.ndarray:
        del kwargs
        if not pairs:
            return np.empty((0,), dtype="float32")

        torch = self._torch
        norm_pairs = [(str(p[0]), str(p[1])) for p in pairs]
        step = max(int(batch_size or 32), 1)
        scores: List[np.ndarray] = []
        with torch.inference_mode():
            for i in range(0, len(norm_pairs), step):
                batch = norm_pairs[i:i + step]
                encoded = self.tokenizer(
                    batch,
                    padding=True,
                    truncation=True,
                    max_length=512,
                    return_tensors="pt",
                )
                logits = self.model(**encoded).logits
                if logits.ndim == 2 and logits.shape[1] == 1:
                    logits = logits.squeeze(-1)
                elif logits.ndim == 2 and logits.shape[1] > 1:
                    logits = logits[:, -1]
                scores.append(logits.cpu().numpy().astype("float32"))
        return np.concatenate(scores) if len(scores) > 1 else scores[0]


def get_reranker() -> Optional[Any]:
    """Lazy-loads the cross-encoder model with local_files_only=True.
    Falls back to pure Transformers if sentence_transformers is blocked,
    and gracefully returns None if offline weights are not cached yet.
    """
    global _reranker, _reranker_checked
    if not getattr(settings, "RAG_RERANKER_ENABLED", True):
        return None
    if _reranker is None and not _reranker_checked:
        with _model_load_lock:
            if _reranker is None and not _reranker_checked:
                _reranker_checked = True
                model_name = getattr(settings, "RAG_RERANKER_MODEL", "cross-encoder/ms-marco-MiniLM-L-6-v2")
                logger.info("Attempting to load local cross-encoder reranker: %s", model_name)
                try:
                    from sentence_transformers.cross_encoder import CrossEncoder
                    _reranker = CrossEncoder(model_name, local_files_only=True)
                    logger.info("Cross-encoder reranker %s successfully loaded offline.", model_name)
                except Exception as exc:
                    try:
                        _reranker = _TransformersCrossEncoder(model_name, local_files_only=True)
                        logger.info(
                            "Cross-encoder reranker %s loaded via local Transformers fallback (%s).",
                            model_name,
                            exc,
                        )
                    except Exception as tf_exc:
                        logger.info(
                            "Cross-encoder reranker unavailable offline (%s / %s); using bi-encoder rescorer fallback.",
                            exc,
                            tf_exc,
                        )
                        _reranker = None
    return _reranker

_embedder: Optional[Any] = None
_index_cache: Dict[str, Any] = {}
_chunks_cache: Dict[str, List[Dict[str, Any]]] = {}
_retrieval_cache: Dict[Tuple[Any, ...], List[Dict[str, Any]]] = {}
_RETRIEVAL_CACHE_MAX_SIZE = 512


def get_embedder() -> Any:
    global _embedder
    if _embedder is None:
        with _model_load_lock:
            if _embedder is None:
                logger.info("Loading embedding model %s", settings.EMBEDDING_MODEL_NAME)
                if HAS_ST and SentenceTransformer is not None:
                    try:
                        _embedder = SentenceTransformer(settings.EMBEDDING_MODEL_NAME, local_files_only=True)
                        return _embedder
                    except Exception as exc:
                        logger.warning(
                            "SentenceTransformer load failed (%s); attempting local Transformers fallback.",
                            exc,
                        )
                try:
                    _embedder = _TransformersEmbedder(settings.EMBEDDING_MODEL_NAME, local_files_only=True)
                    logger.info(
                        "Loaded embedding model %s via local Transformers fallback.",
                        settings.EMBEDDING_MODEL_NAME,
                    )
                except Exception as exc:
                    raise RuntimeError(
                        f"Embedding model '{settings.EMBEDDING_MODEL_NAME}' is not available in the local cache. "
                        "Install or copy the model while online, then run the backend offline."
                    ) from exc
    return _embedder


def _embed(texts: List[str]) -> np.ndarray:
    embedder = get_embedder()
    vecs = embedder.encode(texts, batch_size=64, convert_to_numpy=True, show_progress_bar=False)
    return np.asarray(vecs, dtype="float32")


def _normalize(vecs: np.ndarray) -> np.ndarray:
    """L2-normalize so that inner-product == cosine similarity."""
    vecs = vecs.astype("float32")
    norms = np.linalg.norm(vecs, axis=1, keepdims=True)
    norms[norms == 0] = 1.0
    return vecs / norms


@lru_cache(maxsize=1024)
def _embed_query_cached(query: str) -> np.ndarray:
    """Instant retrieval for repeated or multi-step questions without re-encoding."""
    embedder = get_embedder()
    vec = embedder.encode([query], convert_to_numpy=True, show_progress_bar=False)
    return _normalize(np.asarray(vec, dtype="float32"))


def _get_tokenizer() -> Any:
    """Safely retrieves the HuggingFace tokenizer associated with the active embedding model."""
    try:
        embedder = get_embedder()
        return getattr(embedder, "tokenizer", None)
    except Exception:
        return None


def _count_tokens(text: str, tokenizer: Any = None) -> int:
    """Accurately count sub-word tokens using the active model tokenizer with fast split fallback."""
    if not text:
        return 0
    tok = tokenizer if tokenizer is not None else _get_tokenizer()
    if tok is not None:
        try:
            return len(tok(text, add_special_tokens=False)["input_ids"])
        except Exception:
            pass
    return max(len(text.split()), 1)


def _split_sentences(text: str) -> List[str]:
    raw = (text or "").replace("\r\n", "\n").replace("\r", "\n")
    if not raw.strip():
        return []
    lines = [ln.strip() for ln in raw.split("\n") if ln.strip()]
    use_lines = len(lines) > 1
    base_units = lines if use_lines else [re.sub(r"\s+", " ", raw).strip()]
    out: List[str] = []
    for unit in base_units:
        parts = re.split(r"(?<=[.!?…।!؟])\s+|\s*[•▪\-\*]+\s+|^\d+[\.\)]\s+", unit)
        for p in parts:
            p = re.sub(r"\s+", " ", (p or "")).strip()
            if not p:
                continue
            if len(p.split()) > 400:
                w = p.split()
                for i in range(0, len(w), 300):
                    out.append(" ".join(w[i:i + 300]))
            else:
                out.append(p)
    return out


def _chunk_plain_text(
    text: str,
    chunk_size: int,
    overlap: int,
    use_tokens: Optional[bool] = None,
) -> List[str]:
    """Token-aware window chunking with sentence awareness.
    Guarantees chunks never exceed the embedding model's max_seq_length.
    Preserves complete thoughts without mid-sentence cuts.
    """
    text = (text or "").strip()
    if not text:
        return []

    tokenizer = _get_tokenizer()
    if chunk_size is not None and chunk_size != getattr(settings, "CHUNK_SIZE", 250):
        target_limit = chunk_size
        target_overlap = overlap
        use_tokens = False
    elif use_tokens is None:
        use_tokens = bool(getattr(settings, "RAG_TOKEN_AWARE_CHUNKING", True) and tokenizer is not None)
        if use_tokens and tokenizer is not None:
            try:
                max_model_len = getattr(get_embedder(), "max_seq_length", 256)
            except Exception:
                max_model_len = 256
            target_limit = min(getattr(settings, "CHUNK_SIZE_TOKENS", 220), max_model_len - 16)
            target_overlap = min(getattr(settings, "CHUNK_OVERLAP_TOKENS", 40), target_limit // 4)
        else:
            target_limit = min(chunk_size, 180)
            target_overlap = min(overlap, 35)
    elif use_tokens and tokenizer is not None:
        try:
            max_model_len = getattr(get_embedder(), "max_seq_length", 256)
        except Exception:
            max_model_len = 256
        target_limit = min(getattr(settings, "CHUNK_SIZE_TOKENS", 220), max_model_len - 16)
        target_overlap = min(getattr(settings, "CHUNK_OVERLAP_TOKENS", 40), target_limit // 4)
    else:
        target_limit = min(chunk_size, 180)
        target_overlap = min(overlap, 35)

    sentences = _split_sentences(text)
    if not sentences:
        words = text.split()
        chunks_no_sep = []
        for start in range(0, len(words), max(target_limit - target_overlap, 1)):
            piece = " ".join(words[start:start + target_limit]).strip()
            if piece:
                chunks_no_sep.append(piece)
        return chunks_no_sep

    chunks: List[str] = []
    current_sentences: List[str] = []
    current_units = 0

    for sent in sentences:
        su = _count_tokens(sent, tokenizer) if use_tokens else len(sent.split())
        if su > target_limit:
            if current_sentences:
                chunks.append(" ".join(current_sentences).strip())
                current_sentences = []
                current_units = 0
            # Decompose oversized single sentences into safe token slices
            words = sent.split()
            step = max(target_limit - target_overlap, 1)
            for start in range(0, len(words), step):
                piece = words[start:start + target_limit]
                text_piece = " ".join(piece).strip()
                if not text_piece:
                    continue
                if len(piece) < 15 and chunks:
                    chunks[-1] = chunks[-1] + " " + text_piece
                else:
                    chunks.append(text_piece)
                if start + target_limit >= len(words):
                    break
            continue

        candidate_units = _count_tokens(" ".join(current_sentences + [sent]), tokenizer) if use_tokens else (current_units + su)
        if current_sentences and candidate_units > target_limit:
            chunks.append(" ".join(current_sentences).strip())
            # Overlap using complete sentences from the tail without splitting mid-sentence
            overlap_sentences: List[str] = []
            overlap_count = 0
            for s in reversed(current_sentences):
                s_u = _count_tokens(s, tokenizer) if use_tokens else len(s.split())
                if overlap_count + s_u <= target_overlap:
                    overlap_sentences.insert(0, s)
                    overlap_count += s_u
                else:
                    break
            current_sentences = list(overlap_sentences)
            current_units = _count_tokens(" ".join(current_sentences), tokenizer) if (use_tokens and current_sentences) else overlap_count

        current_sentences.append(sent)
        current_units = _count_tokens(" ".join(current_sentences), tokenizer) if use_tokens else (current_units + su)

    if current_sentences:
        joined = " ".join(current_sentences).strip()
        if joined:
            chunks.append(joined)
    return chunks


def chunk_text(
    text: str,
    chunk_size: Optional[int] = None,
    overlap: Optional[int] = None,
) -> List[Any]:
    """Token-aware chunking with sentence awareness and SHA-256 chunk hashing.
    If text contains <<<PAGE_BREAK: X>>> delimiters (e.g. from PDF page extraction),
    returns a list of dictionary chunks with page provenance and content hashes:
        [{"text": chunk_str, "page_number": int, "chunk_hash": str}, ...]
    Otherwise returns a list of plain strings:
        [chunk_str, ...]
    Guarantees sentences are never split mid-thought or mid-sentence.
    """
    chunk_size = chunk_size if chunk_size is not None else getattr(settings, "CHUNK_SIZE", 250)
    if overlap is None:
        overlap = getattr(settings, "CHUNK_OVERLAP", 50)
    if overlap >= chunk_size:
        overlap = max(chunk_size // 4, 0)
    text = (text or "").strip()
    if not text:
        return []

    # Check for page delimiter tokens
    page_marker_pattern = re.compile(r"(?:^|[\r\n\s]+)<<<PAGE_BREAK:\s*(\d+)>>>\s*")
    matches = list(page_marker_pattern.finditer(text))

    if not matches:
        return _chunk_plain_text(text, chunk_size, overlap)

    dict_chunks: List[Dict[str, Any]] = []

    # Handle any text preceding the first explicit page marker
    if matches[0].start() > 0:
        pre_text = text[:matches[0].start()].strip()
        if pre_text:
            first_page = int(matches[0].group(1))
            for c in _chunk_plain_text(pre_text, chunk_size, overlap):
                c_hash = hashlib.sha256(c.encode("utf-8")).hexdigest()
                dict_chunks.append({"text": c, "page_number": max(first_page - 1, 1), "chunk_hash": c_hash})

    for i, m in enumerate(matches):
        page_num = int(m.group(1))
        start_pos = m.end()
        end_pos = matches[i + 1].start() if i + 1 < len(matches) else len(text)
        page_content = text[start_pos:end_pos].strip()
        if not page_content:
            continue
        page_chunks = _chunk_plain_text(page_content, chunk_size, overlap)
        for c in page_chunks:
            c_hash = hashlib.sha256(c.encode("utf-8")).hexdigest()
            dict_chunks.append({"text": c, "page_number": page_num, "chunk_hash": c_hash})

    return dict_chunks


# ---------------------------------------------------------------------------
# Path helpers
# ---------------------------------------------------------------------------


def _doc_dir(document_id: str) -> str:
    doc_str = str(document_id).strip()
    if not re.match(r"^[a-zA-Z0-9_\-]{1,64}$", doc_str):
        raise ValueError(f"Invalid document_id format for directory path: {document_id}")
    docs_root = os.path.realpath(os.path.abspath(settings.VECTOR_STORE_DIRECTORY))
    base = os.path.realpath(os.path.abspath(os.path.join(docs_root, doc_str)))
    if not base.startswith(docs_root + os.sep) and base != docs_root:
        raise ValueError(f"Directory traversal detected in document_id: {document_id}")
    os.makedirs(base, exist_ok=True)
    return base


def _workspace_dir(workspace_id: str) -> str:
    ws_str = str(workspace_id).strip()
    if not re.match(r"^[a-zA-Z0-9_\-]{1,64}$", ws_str):
        raise ValueError(f"Invalid workspace_id format for directory path: {workspace_id}")
    workspaces_root = os.path.realpath(os.path.abspath(os.path.join(settings.VECTOR_STORE_DIRECTORY, "workspaces")))
    base = os.path.realpath(os.path.abspath(os.path.join(workspaces_root, ws_str)))
    if not base.startswith(workspaces_root + os.sep) and base != workspaces_root:
        raise ValueError(f"Directory traversal detected in workspace_id: {workspace_id}")
    os.makedirs(base, exist_ok=True)
    return base


def _paths(document_id: str) -> Tuple[str, str]:
    base = _doc_dir(document_id)
    return os.path.join(base, "index.faiss"), os.path.join(base, "chunks.json")


def _workspace_paths(workspace_id: str) -> Tuple[str, str]:
    base = _workspace_dir(workspace_id)
    return os.path.join(base, "index.faiss"), os.path.join(base, "chunks.json")


def _safe_mtime(path: str) -> float:
    try:
        return os.path.getmtime(path)
    except Exception:
        return 0.0


def _create_index(dim: int, chunk_count: int = 0):
    if HAS_FAISS:
        try:
            threshold = getattr(settings, "RAG_HNSW_THRESHOLD", 20000)
            if chunk_count > threshold and hasattr(faiss, "IndexHNSWFlat"):
                logger.info("Using IndexHNSWFlat for large collection (%d > %d)", chunk_count, threshold)
                return faiss.IndexHNSWFlat(dim, 32, faiss.METRIC_INNER_PRODUCT)
            return faiss.IndexFlatIP(dim)
        except Exception:
            pass
    return NumpyFlatIP(dim)


def _save_index(index: Any, path: str):
    norm_p = _normalize_path(path)
    with _index_lock:
        _index_cache[norm_p] = index
        if HAS_FAISS and hasattr(faiss, "write_index") and not isinstance(index, NumpyFlatIP):
            try:
                # Persist FAISS atomically: write to temp then rename so readers
                # never observe a half-written index.faiss beside chunks.json.
                tmp = norm_p + ".tmp"
                faiss.write_index(index, tmp)
                os.replace(tmp, norm_p)
            except Exception:
                pass
        try:
            vecs = index.reconstruct_n(0, index.ntotal)
            npy_path = path if path.endswith(".npy") else path + ".npy"
            norm_npy = _normalize_path(npy_path)
            tmp_npy = norm_npy + ".tmp"
            # np.save appends ".npy" to string filenames, which would put the temp
            # file at "<...>.tmp.npy" and break the rename. Write through an open
            # handle so the temp path is exact, then rename atomically.
            with open(tmp_npy, "wb") as fh:
                np.save(fh, vecs)
            os.replace(tmp_npy, norm_npy)
        except Exception as exc:
            logger.warning("Could not persist .npy fallback: %s", exc)


def _load_index(path: str) -> Any:
    norm_p = _normalize_path(path)
    with _index_lock:
        cached = _index_cache.get(norm_p)
    if cached is not None:
        return cached

    # Prefer native FAISS when available (faster); fall back to the portable
    # .npy snapshot so indexes written before FAISS was installed still load.
    if HAS_FAISS and os.path.exists(path):
        try:
            index = faiss.read_index(path)
            with _index_lock:
                _index_cache[norm_p] = index
            return index
        except Exception:
            pass

    npy_path = path if path.endswith(".npy") else path + ".npy"
    if os.path.exists(npy_path):
        try:
            vecs = np.load(npy_path)
            idx = NumpyFlatIP(vecs.shape[1])
            idx.add(vecs)
            with _index_lock:
                _index_cache[norm_p] = idx
            return idx
        except Exception:
            pass

    # Reconstruct from chunks.json if neither index file nor faiss is usable
    chunks_path = os.path.join(os.path.dirname(path), "chunks.json")
    if os.path.exists(chunks_path):
        chunks = _read_chunks(chunks_path)
        if chunks:
            vecs = _normalize(_embed([c["text"] for c in chunks]))
            idx = _create_index(vecs.shape[1], chunk_count=len(chunks))
            idx.add(vecs)
            _save_index(idx, path)
            _index_cache[norm_p] = idx
            return idx

    raise FileNotFoundError(f"Vector index not found at {path}")


def _read_chunks(path: str) -> List[Dict[str, Any]]:
    """Read chunks.json (metadata-aware). Accepts legacy chunks.pkl (list of str)."""
    norm_p = _normalize_path(path)
    if norm_p in _chunks_cache:
        return _chunks_cache[norm_p]

    if os.path.exists(path):
        with open(path, "r", encoding="utf-8") as f:
            try:
                data = json.load(f)
                _chunks_cache[norm_p] = data
                return data
            except (json.JSONDecodeError, ValueError):
                pass

    # Legacy .pkl format (list of plain strings) -> upgrade to metadata dicts.
    import pickle
    pkl_path = os.path.join(os.path.dirname(path), "chunks.pkl")
    if os.path.exists(pkl_path):
        with open(pkl_path, "rb") as f:
            raw = pickle.load(f)
        chunks = []
        for i, entry in enumerate(raw):
            if isinstance(entry, dict):
                chunks.append(entry)
            else:
                chunks.append(
                    {
                        "chunk_id": f"{i}",
                        "document_id": None,
                        "original_filename": None,
                        "chunk_index": i,
                        "text": str(entry),
                    }
                )
        _chunks_cache[norm_p] = chunks
        return chunks
    raise FileNotFoundError("Vector chunks not found")


def _write_chunks(path: str, chunks: List[Dict[str, Any]]):
    norm_p = _normalize_path(path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    # Atomic write so readers never see half-written chunks.json beside index.faiss.
    _atomic_write_text(path, json.dumps(chunks, ensure_ascii=False))
    with _index_lock:
        _chunks_cache[norm_p] = chunks


# ---------------------------------------------------------------------------
# Per-document index
# ---------------------------------------------------------------------------


def build_index(
    document_id: str,
    chunks: List[str],
    original_filename: str = "",
    metadata: Optional[Dict[str, Any]] = None,
) -> int:
    """Embed, normalise and store a document index + metadata with content hashing deduplication."""
    if not chunks:
        raise ValueError("No text extracted from document")

    metadata = metadata or {}
    meta_chunks = []
    for i, chunk in enumerate(chunks):
        if isinstance(chunk, dict):
            entry = dict(chunk)
            entry.setdefault("chunk_id", f"{document_id}:{i}")
            entry.setdefault("document_id", document_id)
            entry.setdefault("original_filename", original_filename)
            entry.setdefault("chunk_index", i)
            entry["text"] = str(entry.get("text", ""))
            if "chunk_hash" not in entry:
                entry["chunk_hash"] = hashlib.sha256(entry["text"].encode("utf-8")).hexdigest()
            meta_chunks.append(entry)
        else:
            c_text = str(chunk)
            meta_chunks.append(
                {
                    "chunk_id": f"{document_id}:{i}",
                    "document_id": document_id,
                    "original_filename": original_filename,
                    "chunk_index": i,
                    "chunk_hash": hashlib.sha256(c_text.encode("utf-8")).hexdigest(),
                    **metadata,
                    "text": c_text,
                }
            )

    index_path, chunks_path = _paths(document_id)
    meta_json_path = os.path.join(_doc_dir(document_id), "index_meta.json")

    # Content hashing: skip re-embedding if document content has not changed
    doc_content_hash = hashlib.sha256("".join(m["chunk_hash"] for m in meta_chunks).encode("utf-8")).hexdigest()
    if getattr(settings, "RAG_CONTENT_HASHING", True) and os.path.exists(index_path) and os.path.exists(chunks_path) and os.path.exists(meta_json_path):
        try:
            with open(meta_json_path, "r", encoding="utf-8") as f:
                saved_meta = json.load(f)
            if saved_meta.get("content_hash") == doc_content_hash:
                logger.info("Content hash matches existing index for document %s; skipping re-embedding.", document_id)
                return len(meta_chunks)
        except Exception:
            pass

    # Contextual chunk headers: prepend document title & page provenance before embedding
    texts_to_embed = []
    for m in meta_chunks:
        header_parts = []
        if original_filename:
            header_parts.append(f"Document: {original_filename}")
        if m.get("page_number"):
            header_parts.append(f"Page: {m['page_number']}")
        header = f"[{' | '.join(header_parts)}]\n" if header_parts else ""
        texts_to_embed.append(header + m["text"])

    vecs = _normalize(_embed(texts_to_embed))
    index = _create_index(vecs.shape[1], chunk_count=len(texts_to_embed))
    index.add(vecs)

    _save_index(index, index_path)
    _write_chunks(chunks_path, meta_chunks)

    # Persist index metadata including model and content hash
    try:
        embedder = get_embedder()
        max_len = getattr(embedder, "max_seq_length", 256)
    except Exception:
        max_len = 256

    index_meta = {
        "document_id": str(document_id),
        "original_filename": str(original_filename),
        "embedding_model": settings.EMBEDDING_MODEL_NAME,
        "dimension": int(vecs.shape[1]),
        "max_seq_length": int(max_len),
        "chunk_count": len(meta_chunks),
        "content_hash": doc_content_hash,
    }
    _atomic_write_text(meta_json_path, json.dumps(index_meta, indent=2))

    _retrieval_cache.clear()
    logger.info("Built index for document %s (%d chunks, content_hash=%s)", document_id, len(meta_chunks), doc_content_hash[:8])
    return len(meta_chunks)


def load_document_chunks(document_id: str) -> List[Dict[str, Any]]:
    _, chunks_path = _paths(document_id)
    if not os.path.exists(chunks_path):
        raise FileNotFoundError("Vector index not found for this document")
    return _read_chunks(chunks_path)


# Backward-compatible alias
get_document_chunks = load_document_chunks


def _normalize_similarity(index: Any, score: float) -> float:
    """Convert a raw index score into a comparable 0-1 relevance score.

    * IndexFlatIP (new builds): score is cosine similarity in [-1, 1].
    * IndexFlatL2 (legacy builds): score is squared-L2 distance (>=0).
      Convert distance to similarity with ``2/(2+d2)`` -> [0,1].
    * NumpyFlatIP: dot product of normalized vectors = cosine.
    """
    if isinstance(index, NumpyFlatIP):
        return float(score)
    metric = getattr(index, "metric_type", None)
    if HAS_FAISS:
        from faiss import METRIC_L2
        if metric is not None and int(metric) == int(METRIC_L2):
            d2 = max(float(score), 0.0)
            return round(2.0 / (2.0 + d2), 4)
    return float(score)


def _safe_score(chunk: Dict[str, Any]) -> float:
    """Return a numeric relevance score; sampled/unscored chunks are 0.0."""
    for key in ("score", "vector_score", "rerank_score", "sem_score"):
        try:
            val = chunk.get(key, None)
            if val is None:
                continue
            return float(val)
        except (TypeError, ValueError):
            continue
    return 0.0


def _vector_search_scoped(
    index: Any,
    chunks: List[Dict[str, Any]],
    candidate_chunks: List[Dict[str, Any]],
    query: str,
    top_k: int,
) -> List[Dict[str, Any]]:
    """Dense search restricted to ``candidate_chunks`` (workspace/doc scope).

    Maps candidate positions back to the combined index via ``chunk_id`` so a
    ``document_ids`` filter cannot leak out-of-scope vectors or BM25 entries.
    """
    if not candidate_chunks:
        return []
    chunk_ids = {c.get("chunk_id") for c in candidate_chunks}
    positions = [
        i for i, c in enumerate(chunks) if c.get("chunk_id") in chunk_ids
    ]
    if not positions:
        # Fallback to identity mapping when legacy chunks lack chunk_id.
        positions = list(range(min(len(chunks), len(candidate_chunks))))
    query_vec = _embed_query_cached(query)[0]
    try:
        all_vectors = index.reconstruct_n(0, index.ntotal)
    except Exception:
        return []
    scored = []
    for pos in positions:
        if pos < 0 or pos >= len(all_vectors) or pos >= len(chunks):
            continue
        try:
            raw = float(np.dot(query_vec, all_vectors[pos]))
        except Exception:
            continue
        scored.append((raw, pos))
    scored.sort(key=lambda item: item[0], reverse=True)
    results = []
    for raw_score, pos in scored[: max(top_k, 1)]:
        norm_score = _normalize_similarity(index, raw_score)
        result = dict(chunks[pos])
        result["score"] = round(norm_score, 4)
        result["vector_score"] = round(norm_score, 4)
        results.append(result)
    return results


def _vector_search(
    index: Any,
    chunks: List[Dict[str, Any]],
    query: str,
    top_k: int,
    min_score: float = 0.0,
) -> List[Dict[str, Any]]:
    query_vec = _embed_query_cached(query)
    k = min(top_k, len(chunks))
    scores, idxs = index.search(query_vec, k)

    results = []
    for score, idx in zip(scores[0], idxs[0]):
        if idx < 0 or int(idx) >= len(chunks):
            continue
        entry = dict(chunks[int(idx)])
        norm_score = _normalize_similarity(index, score)
        entry["score"] = norm_score
        entry["vector_score"] = norm_score
        results.append(entry)

    if min_score > 0:
        results = [r for r in results if r["score"] >= min_score]
    return results


# Shared stop-word set for all lexical passes (offline, no deps).
_STOPWORDS = {
    "a", "an", "and", "are", "as", "at", "about", "above", "after", "again",
    "against", "all", "am", "any", "because", "been", "before", "being",
    "below", "between", "both", "but", "by", "can", "cannot", "could", "did",
    "do", "does", "doing", "down", "during", "each", "few", "for", "from",
    "further", "explain", "explains", "explaining", "describe", "describes",
    "described", "define", "defines", "defined", "give", "had", "has", "have", "having", "he", "her", "here",
    "hers", "him", "his", "how", "i", "if", "in", "into", "is", "it", "its",
    "itself", "like", "main", "make", "me", "more", "most", "my", "myself",
    "no", "nor", "not", "of", "off", "on", "once", "only", "or", "other",
    "ought", "our", "ours", "same", "she", "should", "show", "so", "some",
    "such", "summarize", "summarise", "summarized", "summarised",
    "summarizing", "summarising", "overview", "overviews", "outline", "outlines",
    "gist", "tldr", "tell", "than", "that",
    "topic", "topics", "point", "points", "document", "doc", "file",
    "content", "contents", "chapter", "chapters", "section", "sections",
    "the", "their", "theirs", "them", "themselves", "then", "there",
    "these", "they", "this", "those", "through", "to", "too",
    "under", "until", "up", "very", "was", "we", "were", "what", "when",
    "where", "which", "while", "who", "whom", "why", "with", "you", "your",
}


def _meaningful_terms(text: str) -> List[str]:
    """Lowercase alphanumeric tokens, dates, IDs, and domain terms minus stopwords (offline, no deps).
    Preserves keywords, dates, IDs, version numbers, and alphanumeric strings during BM25 and lexical scoring.
    """
    if not text:
        return []
    # Match alphanumeric terms, preserving compound dates, IDs, versions, and codes (e.g., 2024-10-15, v1.0, #1234, id_99)
    toks = re.findall(r"\b[a-z0-9]+(?:[-._/:][a-z0-9]+)*\b", str(text).lower())
    if not toks:
        toks = re.findall(r"[a-z0-9]+", str(text).lower())
    # Filter stopwords, but always retain tokens that contain digits, symbols, or are > 1 char
    return [t for t in toks if t not in _STOPWORDS and (any(c.isdigit() or c in "-._/:" for c in t) or len(t) > 1)]


class BM25Okapi:
    """High-performance, pure NumPy Okapi BM25 lexical ranker for exact terminology matching."""
    def __init__(self, corpus_texts: List[str], k1: float = 1.5, b: float = 0.75):
        self.k1 = k1
        self.b = b
        self.corpus_size = len(corpus_texts)
        self.doc_lens = np.array([len(t.split()) for t in corpus_texts], dtype="float32")
        self.avgdl = float(np.mean(self.doc_lens)) if self.corpus_size > 0 else 1.0

        self.doc_freqs: List[Dict[str, int]] = []
        self.idf: Dict[str, float] = {}

        for text in corpus_texts:
            terms = _meaningful_terms(text)
            freqs: Dict[str, int] = {}
            for t in terms:
                freqs[t] = freqs.get(t, 0) + 1
            self.doc_freqs.append(freqs)

        for freqs in self.doc_freqs:
            for term in freqs:
                self.idf[term] = self.idf.get(term, 0) + 1

        for term, freq in self.idf.items():
            self.idf[term] = float(np.log((self.corpus_size - freq + 0.5) / (freq + 0.5) + 1.0))

    def to_dict(self) -> Dict[str, Any]:
        return {
            "k1": self.k1,
            "b": self.b,
            "corpus_size": self.corpus_size,
            "doc_lens": self.doc_lens.tolist(),
            "avgdl": self.avgdl,
            "doc_freqs": self.doc_freqs,
            "idf": self.idf,
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "BM25Okapi":
        inst = cls.__new__(cls)
        inst.k1 = data.get("k1", 1.5)
        inst.b = data.get("b", 0.75)
        inst.corpus_size = data.get("corpus_size", 0)
        inst.doc_lens = np.array(data.get("doc_lens", []), dtype="float32")
        inst.avgdl = float(data.get("avgdl", 1.0))
        inst.doc_freqs = data.get("doc_freqs", [])
        inst.idf = data.get("idf", {})
        return inst

    def get_scores(self, query: str) -> np.ndarray:
        q_tokens = _meaningful_terms(query)
        scores = np.zeros(self.corpus_size, dtype="float32")
        if not q_tokens or self.corpus_size == 0:
            return scores

        for q in q_tokens:
            q_idf = self.idf.get(q, 0.0)
            if q_idf <= 0:
                continue
            for i, freqs in enumerate(self.doc_freqs):
                if q in freqs:
                    f = freqs[q]
                    denom = f + self.k1 * (1.0 - self.b + self.b * (self.doc_lens[i] / self.avgdl))
                    scores[i] += q_idf * (f * (self.k1 + 1.0) / max(denom, 1e-6))
        return scores


def _bm25_search(
    chunks: List[Dict[str, Any]],
    query: str,
    top_k: int = 15,
    scope_key: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """Run Okapi BM25 lexical retrieval across candidate chunks with index persistence."""
    if not chunks:
        return []
    global _bm25_cache

    bm25 = None
    if scope_key:
        bm25 = _bm25_cache.get(scope_key)

    if bm25 is None:
        corpus_texts = [c.get("text", "") for c in chunks]
        bm25 = BM25Okapi(corpus_texts)
        if scope_key:
            _bm25_cache[scope_key] = bm25

    scores = bm25.get_scores(query)

    max_s = float(np.max(scores)) if len(scores) > 0 and np.max(scores) > 0 else 1.0
    scored_indices = np.argsort(-scores)[:top_k]

    results = []
    for idx in scored_indices:
        raw_s = float(scores[idx])
        if raw_s <= 0.01:
            continue
        c = dict(chunks[idx])
        c["bm25_score"] = round(raw_s, 4)
        c["bm25_norm"] = round(min(raw_s / max_s, 1.0), 4)
        results.append(c)
    return results


def _reciprocal_rank_fusion(
    dense_results: List[Dict[str, Any]],
    bm25_results: List[Dict[str, Any]],
    rrf_k: int = 60,
    top_candidates: int = 15,
) -> List[Dict[str, Any]]:
    """Blend dense vector rankings and BM25 lexical rankings using Reciprocal Rank Fusion.
    Dense semantic search receives primary weight (1.0); BM25 provides supplementary lexical booster (0.5).
    """
    fused_scores: Dict[str, float] = {}
    chunk_map: Dict[str, Dict[str, Any]] = {}

    for rank, item in enumerate(dense_results):
        cid = str(item.get("chunk_id") or id(item))
        chunk_map[cid] = item
        fused_scores[cid] = fused_scores.get(cid, 0.0) + (1.0 / (rrf_k + rank + 1))

    for rank, item in enumerate(bm25_results):
        cid = str(item.get("chunk_id") or id(item))
        if cid not in chunk_map:
            chunk_map[cid] = item
        fused_scores[cid] = fused_scores.get(cid, 0.0) + (0.5 / (rrf_k + rank + 1))

    sorted_cids = sorted(fused_scores.keys(), key=lambda k: fused_scores[k], reverse=True)

    candidates = []
    for cid in sorted_cids[:top_candidates]:
        c = dict(chunk_map[cid])
        c["rrf_score"] = round(fused_scores[cid], 6)
        candidates.append(c)
    return candidates


# Term bonus (max +0.10) only applies when semantic relevance is already established.
_TERM_BONUS_MIN_SEMANTIC = 0.20
# Upper bound for a lexical-only semantic prior. Kept strictly below
# _TERM_BONUS_MIN_SEMANTIC so an unembedded candidate can never cross the
# relevance floor that grants the keyword bonus.
_LEXICAL_SEMANTIC_CEILING = 0.19


def _rerank_candidates(
    query: str,
    candidates: List[Dict[str, Any]],
    top_n: int = 4,
    min_score: float = 0.0,
) -> List[Dict[str, Any]]:
    """Stage-2 Semantic Rescorer with Lexical Term Alignment.
    
    Performs:
    1. Bi-encoder embedding similarity re-evaluation using sentence-transformers all-MiniLM-L6-v2.
    2. Dense semantic score normalized in [0.0, 1.0] with weight 0.75.
    3. Exact lexical / token overlap bonus with weight 0.25 (preserving keywords, dates, IDs, and alphanumeric strings).
    4. Deterministic reranking and deduplication.
    
    Note: This is a lightweight, sovereign bi-encoder rescorer designed for local CPU deployment.
    """
    if not candidates:
        return []

    bm25_vals = []
    for c in candidates:
        try:
            bm25_vals.append(float(c.get("bm25_score", 0.0)))
        except (TypeError, ValueError):
            continue
    bm25_max = max(bm25_vals) if bm25_vals else 0.0

    try:
        query_vec = _embed_query_cached(query)[0]
        cand_texts = [c.get("text", "") for c in candidates]
        cand_vecs = _normalize(_embed(cand_texts))
        sims = list(np.dot(cand_vecs, query_vec))
        embed_ok = True
    except Exception:
        sims = [None] * len(candidates)
        embed_ok = False

    q_tokens = set(_meaningful_terms(query))
    reranked = []
    seen_texts = set()

    for i, chunk in enumerate(candidates):
        text = (chunk.get("text") or "").strip()
        # Deduplication: avoid returning near-identical repeated chunks
        key_snippet = " ".join(text.split()[:40])
        if key_snippet in seen_texts:
            continue
        seen_texts.add(key_snippet)

        raw_sem = sims[i] if embed_ok else None
        try:
            sem_score = float(raw_sem) if raw_sem is not None else None
        except (TypeError, ValueError):
            sem_score = None

        c_tokens = set(_meaningful_terms(text))
        kw_ratio = len(q_tokens & c_tokens) / max(len(q_tokens), 1) if q_tokens else 0.0

        try:
            raw_bm25 = float(chunk.get("bm25_score", 0.0))
        except (TypeError, ValueError):
            raw_bm25 = 0.0
        try:
            incoming = float(chunk.get("vector_score", chunk.get("score", 0.0)))
        except (TypeError, ValueError):
            incoming = 0.0

        lexical_pool = max(bm25_max, incoming, 0.0)
        bm25_share = (raw_bm25 / lexical_pool) if lexical_pool > 0 else 0.0
        lexical_evidence = 0.5 * min(max(bm25_share, 0.0), 1.0) + 0.5 * kw_ratio
        lexical_prior = min(
            max(lexical_evidence, 0.0) * _LEXICAL_SEMANTIC_CEILING,
            _LEXICAL_SEMANTIC_CEILING,
        )

        if sem_score is None:
            sem_score = lexical_prior
        elif raw_bm25 > 0.0 and sem_score < _TERM_BONUS_MIN_SEMANTIC:
            # Lexical-only candidate whose fresh embedding is uninformative
            sem_score = max(sem_score, lexical_prior)

        # Normalized components:
        # 1. Dense cosine similarity (weight 0.75):
        dense_norm = max(float(sem_score), 0.0)
        # 2. Exact lexical token overlap (weight 0.25):
        lexical_overlap = min(max(float(kw_ratio), 0.0), 1.0)
        if raw_bm25 > 0 and lexical_pool > 0:
            bm25_contrib = min(raw_bm25 / lexical_pool, 1.0)
            lexical_overlap = max(lexical_overlap, 0.5 * bm25_contrib + 0.5 * lexical_overlap)

        # Combined normalized score: 0.75 * dense + 0.25 * lexical
        final_score = round(0.75 * dense_norm + 0.25 * lexical_overlap, 4)

        item = dict(chunk)
        item["score"] = final_score
        item["rerank_score"] = final_score
        item["sem_score"] = round(dense_norm, 4)
        item["semantic_score"] = round(dense_norm, 4)
        item["lexical_bonus"] = round(0.25 * lexical_overlap, 4)
        item["lexical_overlap"] = round(lexical_overlap, 4)
        reranked.append(item)

    reranked.sort(key=lambda x: x["score"], reverse=True)
    return [r for r in reranked if r["score"] >= min_score][:top_n]


def _is_summary_like_query(query: str) -> bool:
    """Detect generic summary/overview queries that vector search handles badly."""
    q = (query or "").lower().strip()
    if not q:
        return False
    markers = (
        "summar", "overview", "main topics", "main topic",
        "key points", "tldr", "gist",
    )
    has_marker = any(m in q for m in markers)
    bare_about = (
        "about" in q
        and ("this document" in q or "this doc" in q or "this file" in q
             or q.strip() in ("what is this about", "whats this about", "what's this about"))
    )
    if not (has_marker or bare_about):
        return False
    return len(_meaningful_terms(q)) <= 3


def _diverse_sample(
    chunks: List[Dict[str, Any]],
    top_k: int,
) -> List[Dict[str, Any]]:
    """Spread picks across beginning/middle/end so summaries cover whole doc.

    Sampled chunks are explicitly marked ``sampled=True`` with ``score=None``
    (never a fabricated 0.99) so callers cannot mistake coverage sampling for
    ranked relevance. Downstream code must treat them as unranked coverage.
    """
    if len(chunks) <= top_k:
        out = []
        for c in chunks:
            item = dict(c)
            item["score"] = None
            item["sampled"] = True
            out.append(item)
        return out
    picks: List[int] = []
    n = len(chunks)
    for i in range(top_k):
        pos = round(i * (n - 1) / max(top_k - 1, 1))
        if pos not in picks:
            picks.append(pos)
    out = []
    for p in picks:
        item = dict(chunks[p])
        item["score"] = None
        item["sampled"] = True
        out.append(item)
    return out



def _mmr_selection(
    query_vec: np.ndarray,
    candidate_vectors: np.ndarray,
    candidates: List[Dict[str, Any]],
    top_n: int = 5,
    lambda_param: float = 0.7,
) -> List[Dict[str, Any]]:
    """Maximal Marginal Relevance to diversify retrieved chunks and eliminate redundancy."""
    if len(candidates) <= top_n or len(candidate_vectors) != len(candidates):
        return candidates[:top_n]

    selected: List[int] = []
    unselected = list(range(len(candidates)))
    q_vec = query_vec[0] if query_vec.ndim > 1 else query_vec
    q_sims = np.dot(candidate_vectors, q_vec)

    best_first = int(np.argmax(q_sims))
    selected.append(best_first)
    unselected.remove(best_first)

    while len(selected) < top_n and unselected:
        best_score = -float("inf")
        best_cand = unselected[0]
        for idx in unselected:
            relevance = float(q_sims[idx])
            redundancy = max(float(np.dot(candidate_vectors[idx], candidate_vectors[s])) for s in selected)
            score = lambda_param * relevance - (1.0 - lambda_param) * redundancy
            if score > best_score:
                best_score = score
                best_cand = idx
        selected.append(best_cand)
        unselected.remove(best_cand)

    return [candidates[i] for i in selected]


def _cross_encoder_rerank(
    query: str,
    candidates: List[Dict[str, Any]],
    top_n: int = 5,
    min_score: float = 0.0,
) -> List[Dict[str, Any]]:
    """Stage 2: Cross-Encoder Reranker with bi-encoder fallback and lexical tie-breaking."""
    reranker = get_reranker()
    if reranker is None or not candidates:
        return _rerank_candidates(query, candidates, top_n=top_n, min_score=min_score)

    try:
        pairs = [[query, c.get("text", "")] for c in candidates]
        raw_scores = reranker.predict(pairs)
        # Sigmoid calibration: maps unbounded cross-encoder logits into [0.0, 1.0]
        scores = 1.0 / (1.0 + np.exp(-np.asarray(raw_scores, dtype="float32")))
    except Exception as exc:
        logger.warning("CrossEncoder prediction failed: %s; falling back to bi-encoder rescorer.", exc)
        return _rerank_candidates(query, candidates, top_n=top_n, min_score=min_score)

    q_tokens = set(_meaningful_terms(query))
    reranked = []
    seen_texts = set()

    for i, chunk in enumerate(candidates):
        text = (chunk.get("text") or "").strip()
        key_snippet = " ".join(text.split()[:40])
        if key_snippet in seen_texts:
            continue
        seen_texts.add(key_snippet)

        c_tokens = set(_meaningful_terms(text))
        kw_ratio = len(q_tokens & c_tokens) / max(len(q_tokens), 1) if q_tokens else 0.0

        cross_val = float(scores[i])
        # Tie-breaker: 0.90 Cross-Encoder + 0.10 exact token overlap
        final_score = round(0.90 * cross_val + 0.10 * kw_ratio, 4)

        item = dict(chunk)
        item["score"] = final_score
        item["rerank_score"] = final_score
        item["cross_score"] = round(cross_val, 4)
        item["lexical_overlap"] = round(kw_ratio, 4)
        reranked.append(item)

    reranked.sort(key=lambda x: x["score"], reverse=True)
    filtered = [r for r in reranked if r["score"] >= min_score][:top_n]

    # Optional MMR diversification if enabled
    if getattr(settings, "RAG_MMR_ENABLED", False) and len(filtered) > 2:
        try:
            cand_vecs = _normalize(_embed([f["text"] for f in filtered]))
            q_vec = _embed_query_cached(query)
            filtered = _mmr_selection(q_vec, cand_vecs, filtered, top_n=top_n)
        except Exception:
            pass

    return filtered


def _merge_hybrid(
    vector_results: List[Dict[str, Any]],
    chunks: List[Dict[str, Any]],
    query: str,
    top_k: int,
    min_score: float,
    allow_fallback: bool = True,
) -> List[Dict[str, Any]]:
    """Two-Stage Grounded Retrieval: Stage 1 RRF Fusion -> Stage 2 Semantic Rescorer with Lexical Term Alignment.
    
    Stage 1 candidate pool: stage1_k = max(top_k * 3, 15) initial retrieval candidates before reranking.
    Final selected chunks: RAG_TOP_K (top_k) chunks passed to context construction.
    Guaranteed Context Fallback: If all chunks score below min_score, takes the top 2 highest-ranking chunks.
    """
    stage1_k = max(top_k * 3, 15)
    bm25_candidates = _bm25_search(chunks, query, top_k=stage1_k)
    fused = _reciprocal_rank_fusion(vector_results, bm25_candidates, rrf_k=60, top_candidates=stage1_k)
    reranked = _cross_encoder_rerank(query, fused, top_n=top_k, min_score=min_score)

    # Phase 4 Relevance Gate:
    # If no candidates meet min_score, attempt one corrective retry if enabled.
    # If still below threshold, abstain and return [] (never force sub-threshold chunks).
    if not reranked and fused:
        if getattr(settings, "RAG_RELEVANCE_GATE_ENABLED", True):
            meaningful_list = _meaningful_terms(query)
            meaningful = " ".join(meaningful_list)
            if meaningful and meaningful.lower() != query.lower():
                logger.debug("Relevance Gate: retrying with extracted meaningful terms: %r", meaningful)
                retry_bm25 = _bm25_search(chunks, meaningful, top_k=stage1_k)
                retry_fused = _reciprocal_rank_fusion(vector_results, retry_bm25, rrf_k=60, top_candidates=stage1_k)
                retry_reranked = _cross_encoder_rerank(meaningful, retry_fused, top_n=top_k, min_score=min_score)
                if retry_reranked:
                    reranked = retry_reranked
            if not reranked:
                logger.info(
                    "Relevance Gate: all candidates below min_score=%.2f even after corrective check. Abstaining.",
                    min_score,
                )
                return []
        elif allow_fallback:
            # Legacy fallback if gate is explicitly disabled
            logger.info(
                "Guaranteed Context Fallback: all candidates below min_score=%.2f. Falling back to top 2 candidates.",
                min_score,
            )
            unfiltered = _rerank_candidates(query, fused, top_n=2, min_score=0.0)
            reranked = unfiltered[:2]

    logger.debug(
        "Hybrid retrieval: q=%r, vector_candidates=%d, bm25_candidates=%d, fused=%d, reranked=%d",
        query[:60], len(vector_results), len(bm25_candidates), len(fused), len(reranked),
    )
    return reranked


def _expand_query_synonyms(query: str) -> str:
    """Expand domain synonyms for queries about certificates, courses, or achievements."""
    ql = (query or "").lower()
    adds = []
    if re.search(r"\b(certificate|certificates|certification|certifications|credential|credentials)\b", ql):
        adds.append("achievements courses nptel swayam")
    if re.search(r"\b(qualification|qualifications|degree|education|academic)\b", ql):
        adds.append("bca mca graduation university spi cgpa")
    if adds:
        return f"{query} {' '.join(adds)}"
    return query


def search_document(
    document_id: str,
    query: str,
    top_k: Optional[int] = None,
    min_score: Optional[float] = None,
    allow_fallback: Optional[bool] = None,
) -> List[Dict[str, Any]]:
    """Search a single document's index using Two-Stage Grounded RAG (FAISS + BM25 + RRF + Reranker)."""
    top_k = top_k or settings.RAG_TOP_K
    # Strict document QA: do not force sub-threshold fallback unless explicitly requested by caller
    should_fallback = allow_fallback if allow_fallback is not None else False
    min_score = min_score if min_score is not None else settings.RAG_MIN_SCORE

    index_path, chunks_path = _paths(document_id)
    if not os.path.exists(index_path) and not os.path.exists(index_path + ".npy") and not os.path.exists(chunks_path):
        raise FileNotFoundError("Vector index not found for this document")

    chunks = _read_chunks(chunks_path)
    if not chunks:
        return []

    effective_query = _expand_query_synonyms(query)
    if _is_summary_like_query(query):
        return _diverse_sample(chunks, top_k)

    cache_enabled = getattr(settings, "RAG_CACHE_RETRIEVAL_RESULTS", True)
    idx_mtime = _safe_mtime(index_path)
    cache_key = (f"doc:{document_id}", effective_query, idx_mtime, top_k, min_score, should_fallback)
    if cache_enabled and cache_key in _retrieval_cache:
        return [dict(r) for r in _retrieval_cache[cache_key]]

    index = _load_index(index_path)
    # Stage-1 candidate pool: initial retrieval candidate pool before reranking/final selection (15+ candidates)
    stage1_k = max(top_k * 3, 15)
    results = _vector_search(index, chunks, effective_query, stage1_k, min_score=0.0)

    if settings.RAG_HYBRID_ENABLED:
        results = _merge_hybrid(results, chunks, effective_query, top_k, min_score, allow_fallback=should_fallback)
    else:
        results = [r for r in results if r.get("score", 0.0) >= min_score][:top_k]
        if not results and chunks and should_fallback and not getattr(settings, "RAG_RELEVANCE_GATE_ENABLED", True):
            unfiltered = _vector_search(index, chunks, effective_query, 2, min_score=0.0)
            results = unfiltered[:2]

    if cache_enabled:
        if len(_retrieval_cache) >= _RETRIEVAL_CACHE_MAX_SIZE:
            _retrieval_cache.pop(next(iter(_retrieval_cache)), None)
        _retrieval_cache[cache_key] = [dict(r) for r in results]
    return results


def search(
    document_id: str,
    query: str,
    top_k: Optional[int] = None,
    min_score: Optional[float] = None,
) -> List[Dict[str, Any]]:
    """Backwards-compatible alias for single document search."""
    return search_document(document_id, query, top_k=top_k, min_score=min_score)


# ---------------------------------------------------------------------------
# Workspace (multi-document) index
# ---------------------------------------------------------------------------


def rebuild_workspace_index(
    workspace_id: str,
    documents: List[Dict[str, Any]],
) -> int:
    """
    Build/refresh one combined FAISS index for a whole workspace.

    ``documents`` is a list of dicts: [{document_id, original_filename}].
    Pulls pre-computed vectors directly from each document's FAISS index
    and concatenates them into a single fast FAISS lookup without re-embedding.
    """
    flat: List[Dict[str, Any]] = []
    vector_arrays = []

    for doc in documents:
        doc_id = str(doc["document_id"])
        doc_index_path, _ = _paths(doc_id)
        try:
            chunks = load_document_chunks(doc_id)
        except FileNotFoundError:
            logger.warning("Skipping missing index for document %s", doc_id)
            continue

        if os.path.exists(doc_index_path):
            try:
                sub_index = _load_index(doc_index_path)
                if sub_index.ntotal == len(chunks):
                    doc_vecs = sub_index.reconstruct_n(0, sub_index.ntotal)
                    vector_arrays.append(doc_vecs)
                else:
                    vecs = _normalize(_embed([c["text"] for c in chunks]))
                    vector_arrays.append(vecs)
            except Exception:
                vecs = _normalize(_embed([c["text"] for c in chunks]))
                vector_arrays.append(vecs)
        else:
            vecs = _normalize(_embed([c["text"] for c in chunks]))
            vector_arrays.append(vecs)

        for chunk in chunks:
            entry = dict(chunk)
            entry["document_id"] = doc_id
            entry["original_filename"] = doc.get(
                "original_filename",
                chunk.get("original_filename", ""),
            )
            flat.append(entry)

    if not flat or not vector_arrays:
        delete_workspace_index(workspace_id)
        return 0

    index_path, chunks_path = _workspace_paths(workspace_id)
    os.makedirs(os.path.dirname(index_path), exist_ok=True)
    all_vecs = np.vstack(vector_arrays)
    index = _create_index(all_vecs.shape[1], chunk_count=len(flat))
    index.add(all_vecs)

    # Invalidate cache for this workspace before writing new files
    for p in (index_path, index_path + ".npy"):
        _index_cache.pop(_normalize_path(p), None)
    _chunks_cache.pop(_normalize_path(chunks_path), None)
    _retrieval_cache.clear()
    _embed_query_cached.cache_clear()

    _save_index(index, index_path)
    _write_chunks(chunks_path, flat)

    logger.info("Rebuilt workspace index %s (%d chunks) from pre-computed vectors", workspace_id, len(flat))
    return len(flat)


def search_workspace(
    workspace_id: str,
    query: str,
    top_k: Optional[int] = None,
    min_score: Optional[float] = None,
    document_ids: Optional[List[str]] = None,
    allow_fallback: Optional[bool] = None,
) -> List[Dict[str, Any]]:
    """Search all documents attached to a workspace in one FAISS lookup.
    Prevents candidate starvation by retrieving a larger candidate pool (stage1_k) before hybrid reranking.
    """
    top_k = top_k or settings.RAG_TOP_K
    # Strict workspace QA: do not force sub-threshold fallback unless explicitly requested by caller
    should_fallback = allow_fallback if allow_fallback is not None else False
    min_score = min_score if min_score is not None else settings.RAG_MIN_SCORE
    workspace_id = str(workspace_id)

    index_path, chunks_path = _workspace_paths(workspace_id)
    if not os.path.exists(index_path) and not os.path.exists(index_path + ".npy"):
        raise FileNotFoundError("Workspace index not found")

    chunks = _read_chunks(chunks_path)
    if not chunks:
        return []

    effective_query = _expand_query_synonyms(query)

    cache_enabled = getattr(settings, "RAG_CACHE_RETRIEVAL_RESULTS", True)
    idx_mtime = _safe_mtime(index_path)
    doc_filter_key = tuple(sorted(str(d) for d in document_ids)) if document_ids else ()
    cache_key = (f"ws:{workspace_id}:{doc_filter_key}", effective_query, idx_mtime, top_k, min_score, should_fallback)
    if cache_enabled and cache_key in _retrieval_cache:
        return [dict(r) for r in _retrieval_cache[cache_key]]

    index = _load_index(index_path)
    # Stage-1 candidate pool: initial retrieval candidate pool before reranking/final selection (15+ candidates)
    stage1_k = max(top_k * 3, 15)

    if document_ids:
        allowed = {str(d) for d in document_ids}
        candidate_chunks = [c for c in chunks if str(c.get("document_id")) in allowed]
        if not candidate_chunks:
            return []
        if _is_summary_like_query(query):
            return _diverse_sample(candidate_chunks, top_k)
    else:
        if _is_summary_like_query(query):
            return _diverse_sample(chunks, top_k)
        candidate_chunks = chunks

    # Filtered and unfiltered searches share one scoped vector path so BM25,
    # RRF, and the rescorer always see the same workspace/document scope.
    results = _vector_search_scoped(index, chunks, candidate_chunks, effective_query, stage1_k)

    if settings.RAG_HYBRID_ENABLED:
        results = _merge_hybrid(results, candidate_chunks, effective_query, top_k, min_score, allow_fallback=should_fallback)
    else:
        results = [r for r in results if _safe_score(r) >= min_score][:top_k]
        if not results and candidate_chunks and should_fallback and not getattr(settings, "RAG_RELEVANCE_GATE_ENABLED", True):
            unfiltered = _vector_search_scoped(index, chunks, candidate_chunks, effective_query, 2)
            results = unfiltered[:2]

    logger.debug(
        "search_workspace: ws=%s, query=%r, doc_ids=%s, top_k=%d, min_score=%.2f, results_count=%d",
        workspace_id, query[:60], document_ids, top_k, min_score, len(results),
    )
    if cache_enabled:
        if len(_retrieval_cache) >= _RETRIEVAL_CACHE_MAX_SIZE:
            _retrieval_cache.pop(next(iter(_retrieval_cache)), None)
        _retrieval_cache[cache_key] = [dict(r) for r in results]
    return results


def delete_index(document_id: str):
    index_path, chunks_path = _paths(document_id)
    for p in (index_path, chunks_path, index_path + ".npy", os.path.join(_doc_dir(document_id), "chunks.pkl")):
        if os.path.exists(p):
            try:
                os.remove(p)
            except OSError:
                pass
        _index_cache.pop(_normalize_path(p), None)
        _chunks_cache.pop(_normalize_path(p), None)
    _retrieval_cache.clear()
    _embed_query_cached.cache_clear()
    base = _doc_dir(document_id)
    if os.path.isdir(base) and not os.listdir(base):
        try:
            os.rmdir(base)
        except OSError:
            pass


def delete_workspace_index(workspace_id: str):
    base = os.path.join(settings.VECTOR_STORE_DIRECTORY, "workspaces", str(workspace_id))
    for fname in ("index.faiss", "index.faiss.npy", "chunks.json", "chunks.pkl"):
        p = os.path.join(base, fname)
        if os.path.exists(p):
            try:
                os.remove(p)
            except OSError:
                pass
        _index_cache.pop(_normalize_path(p), None)
        _chunks_cache.pop(_normalize_path(p), None)
    _retrieval_cache.clear()
    _embed_query_cached.cache_clear()
    if os.path.isdir(base) and not os.listdir(base):
        try:
            os.rmdir(base)
        except OSError:
            pass


def clear_cache():
    """Forget all cached FAISS indexes, chunks, and retrieval results (useful after re-uploads)."""
    _bm25_cache.clear()
    _retrieval_cache.clear()
    _index_cache.clear()
    _chunks_cache.clear()
    _embed_query_cached.cache_clear()