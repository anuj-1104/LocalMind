import os
import secrets
import logging
from typing import Optional
from functools import lru_cache
# pyrefly: ignore [missing-import]
from dotenv import load_dotenv # type: ignore

load_dotenv()

logger = logging.getLogger("localmind")

# Force HuggingFace / Transformers to operate 100% offline with zero network pings
os.environ["HF_HUB_OFFLINE"] = os.getenv("HF_HUB_OFFLINE", "1")
os.environ["TRANSFORMERS_OFFLINE"] = os.getenv("TRANSFORMERS_OFFLINE", "1")
os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"
os.environ["TOKENIZERS_PARALLELISM"] = "false"


class Settings:
    APP_NAME: str = os.getenv("APP_NAME", "LocalMind AI")
    APP_ENV: str = os.getenv("APP_ENV", "development")

    HOST: str = os.getenv("HOST", "0.0.0.0")
    PORT: int = int(os.getenv("PORT", "8000"))

    DATABASE_ENGINE: str = "sqlite"
    DATABASE_NAME: str = os.getenv("DATABASE_NAME", "localmind_ai")
    MONGODB_URL: str = os.getenv("MONGODB_URL", "mongodb://localhost:27017")  # Legacy/Optional fallback

    JWT_SECRET_KEY: str = os.getenv("JWT_SECRET_KEY", "")
    JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "10080"))

    # Configurable auth rate limiting (generous default: 20 per minute)
    AUTH_RATE_LIMIT_PER_MINUTE: int = int(os.getenv("AUTH_RATE_LIMIT_PER_MINUTE", "20"))
    AUTH_RATE_LIMIT_WINDOW_SECONDS: int = int(os.getenv("AUTH_RATE_LIMIT_WINDOW_SECONDS", "60"))

    def _resolve_jwt_secret(self, secret_file_path: Optional[str] = None) -> str:
        env_secret = (os.getenv("JWT_SECRET_KEY") or "").strip()
        if len(env_secret) >= 32:
            return env_secret

        target_path = secret_file_path or os.path.join(self.BASE_DIR, ".jwt_secret")
        if os.path.exists(target_path):
            try:
                with open(target_path, "r", encoding="utf-8") as f:
                    stored = f.read().strip()
                if len(stored) >= 32:
                    logger.warning("JWT_SECRET_KEY was unset or < 32 bytes; loaded persistent secret from %s", target_path)
                    return stored
            except Exception as e:
                logger.warning("Failed to read persistent JWT secret from %s: %s", target_path, e)

        new_secret = secrets.token_hex(32)  # 64 hex characters = 32 bytes
        try:
            with open(target_path, "w", encoding="utf-8") as f:
                f.write(new_secret)
            logger.warning("JWT_SECRET_KEY was unset or < 32 bytes; generated and persisted new secret to %s", target_path)
        except Exception as e:
            logger.warning("Could not persist generated JWT secret to %s: %s", target_path, e)
        return new_secret

    def __init__(self) -> None:
        resolved_secret = self._resolve_jwt_secret()
        object.__setattr__(self, "JWT_SECRET_KEY", resolved_secret)

    OLLAMA_BASE_URL: str = os.getenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434")
    OLLAMA_MODEL: str = os.getenv("OLLAMA_MODEL", "qwen2.5:1.5b")
    OLLAMA_MODEL_FAST: str = os.getenv("OLLAMA_MODEL_FAST", os.getenv("OLLAMA_MODEL_Fast", "qwen2.5:1.5b"))
    OLLAMA_MODEL_DEEP: str = os.getenv("OLLAMA_MODEL_DEEP", os.getenv("OLLAMA_MODEL_Deep", "qwen2.5:3b"))
    OLLAMA_TIMEOUT: int = int(os.getenv("OLLAMA_TIMEOUT", "180"))
    OLLAMA_NUM_CTX: int = int(os.getenv("OLLAMA_NUM_CTX", "4096"))
    OLLAMA_NUM_PREDICT: int = int(os.getenv("OLLAMA_NUM_PREDICT", "2048"))


    MAX_FILE_SIZE_MB: int = int(os.getenv("MAX_FILE_SIZE_MB", "50"))

    BASE_DIR: str = os.path.dirname(os.path.abspath(__file__))
    SQLITE_DB_PATH: str = os.getenv("SQLITE_DB_PATH", os.path.join(os.path.dirname(os.path.abspath(__file__)), "localmind.db"))
    UPLOAD_DIRECTORY: str = os.getenv("UPLOAD_DIRECTORY", os.path.join(os.path.dirname(os.path.abspath(__file__)), "uploads"))
    VECTOR_STORE_DIRECTORY: str = os.getenv("VECTOR_STORE_DIRECTORY", os.path.join(os.path.dirname(os.path.abspath(__file__)), "vector_store"))

    EMBEDDING_MODEL_NAME: str = "sentence-transformers/all-MiniLM-L6-v2"


    CHUNK_SIZE: int = int(os.getenv("CHUNK_SIZE", "250"))
    CHUNK_OVERLAP: int = int(os.getenv("CHUNK_OVERLAP", "50"))
    RAG_TOP_K: int = int(os.getenv("RAG_TOP_K", "5"))
    # Empirically calibrated relevance threshold:
    # Baseline for all-MiniLM-L6-v2 random/tangential noise is ~0.18-0.25.
    # Default is calibrated to 0.30 to filter out unrelated semantic drift while preserving factual recall.
    # Fully configurable via RAG_MIN_SCORE environment variable without requiring code changes.
    RAG_MIN_SCORE: float = float(os.getenv("RAG_MIN_SCORE", "0.30"))
    RAG_HYBRID_ENABLED: bool = os.getenv("RAG_HYBRID_ENABLED", "true").lower() in ("1", "true", "yes")
    MAX_SUMMARY_CHARS: int = int(os.getenv("MAX_SUMMARY_CHARS", "15000"))
    MAX_CONTEXT_CHARS: int = int(os.getenv("MAX_CONTEXT_CHARS", "6500"))

    # --- Advanced RAG Pipeline Configuration (Phase 1-5) ---
    # Phase 1: Foundations & Token-Aware Sizing
    CHUNK_SIZE_TOKENS: int = int(os.getenv("CHUNK_SIZE_TOKENS", "220"))
    CHUNK_OVERLAP_TOKENS: int = int(os.getenv("CHUNK_OVERLAP_TOKENS", "40"))
    RAG_TOKEN_AWARE_CHUNKING: bool = os.getenv("RAG_TOKEN_AWARE_CHUNKING", "true").lower() in ("1", "true", "yes")
    RAG_CONTENT_HASHING: bool = os.getenv("RAG_CONTENT_HASHING", "true").lower() in ("1", "true", "yes")

    # Phase 2: Cross-Encoder Reranker & Modern Embeddings
    RAG_RERANKER_ENABLED: bool = os.getenv("RAG_RERANKER_ENABLED", "true").lower() in ("1", "true", "yes")
    RAG_RERANKER_MODEL: str = os.getenv("RAG_RERANKER_MODEL", "cross-encoder/ms-marco-MiniLM-L-6-v2")
    RAG_STAGE1_K: int = int(os.getenv("RAG_STAGE1_K", "30"))
    RAG_MMR_ENABLED: bool = os.getenv("RAG_MMR_ENABLED", "false").lower() in ("1", "true", "yes")
    RAG_PARENT_CHILD_ENABLED: bool = os.getenv("RAG_PARENT_CHILD_ENABLED", "false").lower() in ("1", "true", "yes")

    # Phase 3: Query Intelligence & History-Aware Rewriting
    RAG_QUERY_REWRITE_ENABLED: bool = os.getenv("RAG_QUERY_REWRITE_ENABLED", "true").lower() in ("1", "true", "yes")
    RAG_QUERY_ROUTER_ENABLED: bool = os.getenv("RAG_QUERY_ROUTER_ENABLED", "true").lower() in ("1", "true", "yes")
    RAG_HYDE_ENABLED: bool = os.getenv("RAG_HYDE_ENABLED", "false").lower() in ("1", "true", "yes")

    # Phase 4: Grounding & Relevance Gate
    RAG_RELEVANCE_GATE_ENABLED: bool = os.getenv("RAG_RELEVANCE_GATE_ENABLED", "true").lower() in ("1", "true", "yes")
    RAG_GROUNDING_VERIFIER_ENABLED: bool = os.getenv("RAG_GROUNDING_VERIFIER_ENABLED", "true").lower() in ("1", "true", "yes")
    RAG_CITATION_VALIDATION_ENABLED: bool = os.getenv("RAG_CITATION_VALIDATION_ENABLED", "true").lower() in ("1", "true", "yes")

    # Phase 5: Scalable Vector Storage & Polish
    RAG_HNSW_THRESHOLD: int = int(os.getenv("RAG_HNSW_THRESHOLD", "20000"))
    RAG_CACHE_RETRIEVAL_RESULTS: bool = os.getenv("RAG_CACHE_RETRIEVAL_RESULTS", "true").lower() in ("1", "true", "yes")
    RAG_ENCRYPTION_AT_REST: bool = os.getenv("RAG_ENCRYPTION_AT_REST", "false").lower() in ("1", "true", "yes")

    ALLOWED_DOCUMENT_EXTENSIONS = {".pdf", ".docx", ".txt", ".csv", ".md"}
    ALLOWED_IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif", ".webp"}

    LLM_PROVIDER: str = os.getenv("LLM_PROVIDER", "ollama")
    GROQ_API_KEY: Optional[str] = os.getenv("GROQ_API_KEY", "")
    GROQ_MODEL: str = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile")

@lru_cache()
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
