"""Migration script to safely rebuild all FAISS vector indices and BM25 caches."""
import os
import sys
import logging

# Ensure backend root is on sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from config import settings
from database import get_db
from services import rag_service
from services.document_service import extract_text

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("rebuild_migration")


def rebuild_all():
    db = get_db()
    docs = list(db.documents.find())
    logger.info("Found %d documents to inspect/re-index in database.", len(docs))

    success = 0
    failed = 0
    for d in docs:
        doc_id = str(d["_id"])
        file_path = d.get("file_path")
        file_type = d.get("file_type", "txt")
        filename = d.get("original_filename", "Document")

        if not file_path or not os.path.exists(file_path):
            logger.warning("File missing on disk for doc %s (%s). Skipping.", doc_id, filename)
            failed += 1
            continue

        try:
            logger.info("Re-indexing document %s: %s", doc_id, filename)
            text = extract_text(file_path, file_type)
            if not text.strip():
                logger.warning("Empty text extracted for doc %s. Skipping.", doc_id)
                continue
            chunks = rag_service.chunk_text(text, original_filename=filename)
            rag_service.build_index(doc_id, chunks, original_filename=filename)
            db.documents.update_one(
                {"_id": d["_id"]},
                {"$set": {"total_chunks": len(chunks), "status": "ready"}},
            )
            success += 1
        except Exception as exc:
            logger.error("Failed to re-index doc %s: %s", doc_id, exc, exc_info=True)
            failed += 1

    # Rebuild workspace indices
    workspaces = list(db.workspaces.find())
    logger.info("Found %d workspaces to refresh.", len(workspaces))
    for ws in workspaces:
        ws_id = str(ws["_id"])
        try:
            doc_meta = []
            for did in ws.get("documents", []):
                d_row = db.documents.find_one({"_id": did})
                if d_row:
                    doc_meta.append({
                        "document_id": str(d_row["_id"]),
                        "original_filename": d_row.get("original_filename", "Document"),
                        "file_type": d_row.get("file_type", "txt"),
                        "total_chunks": d_row.get("total_chunks", 0),
                        "status": d_row.get("status", "ready"),
                    })
            if doc_meta:
                rag_service.rebuild_workspace_index(ws_id, doc_meta)
                logger.info("Rebuilt workspace index for ws %s (%s)", ws_id, ws.get("name"))
        except Exception as exc:
            logger.error("Failed to rebuild workspace %s: %s", ws_id, exc)

    rag_service.clear_cache()
    logger.info("Migration complete: %d documents re-indexed, %d skipped/failed.", success, failed)


if __name__ == "__main__":
    rebuild_all()
