#!/usr/bin/env python3
"""
scripts/download_models.py

One-time optional script to pre-download all local embedding and reranking models
into the local HuggingFace cache directory. Once downloaded, the application operates
100% offline and air-gapped with zero internet connectivity and local_files_only=True.
"""

import sys
import os
import argparse
import logging

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("download_models")


def download_models(models_list: list):
    try:
        from sentence_transformers import SentenceTransformer
        from sentence_transformers.cross_encoder import CrossEncoder
    except ImportError as exc:
        logger.error("sentence-transformers is not installed: %s", exc)
        sys.exit(1)

    for m in models_list:
        logger.info("Checking/downloading model: %s", m)
        try:
            if "rerank" in m.lower() or "cross-encoder" in m.lower():
                CrossEncoder(m)
                logger.info("Successfully cached cross-encoder model: %s", m)
            else:
                SentenceTransformer(m)
                logger.info("Successfully cached embedding model: %s", m)
        except Exception as e:
            logger.warning("Could not download %s (may require internet or manual copy): %s", m, e)

    logger.info("Model download process completed.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Download and cache local RAG models")
    parser.add_argument(
        "--models",
        nargs="+",
        default=[
            "sentence-transformers/all-MiniLM-L6-v2",
            "cross-encoder/ms-marco-MiniLM-L-6-v2",
            "BAAI/bge-small-en-v1.5",
        ],
        help="List of model HuggingFace repo IDs to pre-cache",
    )
    args = parser.parse_args()
    download_models(args.models)
