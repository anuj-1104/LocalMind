import asyncio
# pyrefly: ignore [missing-import]
from fastapi import APIRouter, HTTPException, Depends, UploadFile, File, Form, BackgroundTasks, Header, Query, Request
from fastapi.responses import FileResponse, HTMLResponse, StreamingResponse
from core.sse import format_sse, error_stream, SSE_HEADERS
# pyrefly: ignore [missing-import]
from bson import ObjectId
from typing import Optional
import os
import logging
import mimetypes
from html import escape
from urllib.parse import unquote

try:
    from docx import Document as DocxDocument
except ImportError:
    DocxDocument = None

from database import get_db
from dependencies import get_current_user_id
from config import settings
from schemas.document_schema import DocumentAskRequest
from schemas.workspace_schema import WorkspaceStudyRequest
from models.document_model import new_document
from core.security import decode_access_token, TokenError
from core.reliability import sanitize_filename_for_prompt, validate_retrieved_chunks, validate_and_sanitize_citations, get_grounding_confidence

from utils.file_utils import (
    is_allowed_document,
    generate_unique_filename,
    get_upload_path,
    delete_file_if_exists,
    get_extension,
)

from utils.object_id import (
    serialize_doc,
    serialize_list,
    is_valid_object_id,
)

from services.document_service import extract_text
from services.rag_service import (
    chunk_text,
    build_index,
    search_document,
    load_document_chunks,
    delete_index,
)

from services.ollama_service import (
    ollama_service,
    OllamaServiceError,
)
from utils.study_utils import (
    clean_study_topic,
    extract_study_json,
    normalize_flashcard,
    generate_heuristic_flashcards,
    format_and_deduplicate_flashcards,
)


logger = logging.getLogger("localmind")


router = APIRouter(
    prefix="/api/documents",
    tags=["Documents"]
)


# ============================================================
# CONFIGURATION
# ============================================================

UPLOAD_CHUNK_SIZE = 1024 * 1024       # 1 MB
MAX_CONTEXT_CHARS = settings.MAX_CONTEXT_CHARS  # shared NotebookLM-style budget (6000)
RETRIEVAL_TOP_K = settings.RAG_TOP_K
FINAL_CONTEXT_CHUNKS = settings.RAG_TOP_K



def _add_document_to_workspace_record(workspace: dict, document_id: str, db_handle=None):
    """Append document_id to workspace.document_ids (used on direct upload)."""
    db = db_handle if db_handle is not None else get_db()
    attached = [str(d) for d in (workspace.get("document_ids") or [])]
    if document_id not in attached:
        attached.append(document_id)
        db.workspaces.update_one(
            {"_id": workspace["_id"]},
            {"$set": {"document_ids": attached}},
        )


def _rebuild_workspace_for_document(document_id: str):
    """Rebuild the workspace index that contains the given ready document."""
    db = get_db()
    doc = db.documents.find_one({"_id": ObjectId(document_id)})
    if not doc or not doc.get("workspace_id"):
        return
    workspace_id = str(doc["workspace_id"])
    try:
        from routers.workspace_router import _refresh_workspace_index
        _refresh_workspace_index(workspace_id)
    except Exception as exc:
        logger.error("Failed to refresh workspace index for ws=%s: %s", workspace_id, exc)


def _on_document_deleted_from_workspace(workspace_id, document_id: str):
    """Remove a deleted document from its workspace and refresh the index."""
    from datetime import datetime as _dt, timezone as _tz

    db = get_db()
    ws_oid = ObjectId(workspace_id) if is_valid_object_id(str(workspace_id)) else workspace_id
    ws = db.workspaces.find_one({"_id": ws_oid})
    if ws:
        attached = [str(d) for d in (ws.get("document_ids") or []) if str(d) != str(document_id)]
        db.workspaces.update_one(
            {"_id": ws["_id"]},
            {"$set": {"document_ids": attached, "updated_at": _dt.now(_tz.utc)}},
        )
    try:
        from routers.workspace_router import _refresh_workspace_index
        _refresh_workspace_index(str(workspace_id))
    except Exception as exc:
        logger.error("Failed to refresh workspace index after deletion for ws=%s: %s", workspace_id, exc)


# ============================================================
# STREAM FILE TO DISK
# ============================================================

async def save_upload_file(
    file: UploadFile,
    dest_path: str,
):
    """
    Save uploaded file in small chunks.

    Advantages:
    - Does not load the complete file into RAM
    - Checks file size while uploading
    - Deletes incomplete file on failure
    """
    max_size_bytes = settings.MAX_FILE_SIZE_MB * 1024 * 1024
    total_size = 0

    try:
        with open(dest_path, "wb") as output_file:

            while True:
                chunk = await file.read(UPLOAD_CHUNK_SIZE)

                if not chunk:
                    break

                total_size += len(chunk)

                if total_size > max_size_bytes:
                    raise HTTPException(
                        status_code=400,
                        detail=(
                            f"File exceeds the maximum limit of {settings.MAX_FILE_SIZE_MB} MB. "
                            f"Received file is too large. Supported formats: PDF, DOCX, TXT, CSV, MD."
                        )
                    )

                output_file.write(chunk)

        return total_size

    except Exception:
        delete_file_if_exists(dest_path)
        raise

    finally:
        await file.close()


@router.get("/limits")
def get_document_limits():
    """Return document upload policies, formats, and size limits for client UIs."""
    return {
        "success": True,
        "data": {
            "max_file_size_mb": settings.MAX_FILE_SIZE_MB,
            "max_file_size_bytes": settings.MAX_FILE_SIZE_MB * 1024 * 1024,
            "allowed_extensions": sorted(list(settings.ALLOWED_DOCUMENT_EXTENSIONS)),
            "display_formats": "PDF, DOCX, TXT, CSV, MD",
            "recommended_workspace_docs": "1 to 50+ documents",
            "message": f"Supported formats: PDF, DOCX, TXT, CSV, MD. Maximum file size: {settings.MAX_FILE_SIZE_MB} MB per file.",
        }
    }


def build_context(
    relevant_chunks: list,
    max_chunks: int = FINAL_CONTEXT_CHUNKS,
    max_chars: int = MAX_CONTEXT_CHARS,
) -> str:
    """
    Join relevant chunks (dicts with a 'text' key, or plain strings) into one
    context string with source document tags, bounded so the local LLM is never flooded.
    """

    context_parts = []
    current_size = 0

    for chunk in relevant_chunks[:max_chunks]:
        if isinstance(chunk, dict):
            text = chunk.get("text") or ""
            fname = sanitize_filename_for_prompt(chunk.get("original_filename") or "Document")
            chunk_idx = chunk.get("chunk_index")
            actual_page = chunk.get("page_number")
            chunk_display = (chunk_idx + 1) if chunk_idx is not None else 1
            if actual_page is not None:
                tagged_chunk = f"[DOCUMENT: {fname} | Page: {actual_page}]\n{text}"
            else:
                tagged_chunk = f"[DOCUMENT: {fname} | Chunk: {chunk_display}]\n{text}"
        else:
            tagged_chunk = str(chunk)

        chunk_size = len(tagged_chunk)

        if not tagged_chunk.strip():
            continue

        if current_size + chunk_size > max_chars:
            remaining = max_chars - current_size
            if remaining > 300:
                sub = tagged_chunk[:remaining]
                last_period = max(sub.rfind(".\n"), sub.rfind(". "), sub.rfind("\n"), sub.rfind("। "))
                if last_period > 100:
                    sub = sub[:last_period + 1]
                    context_parts.append(sub)
                    current_size += len(sub)
            break

        context_parts.append(tagged_chunk)
        current_size += chunk_size

    return "\n\n---\n\n".join(context_parts)


def _process_document_in_background(document_id: str, dest_path: str, file_type: str, original_filename: str, target_workspace_id: Optional[str]):
    from datetime import datetime as _dt, timezone as _tz
    db = get_db()
    db.documents.update_one(
        {"_id": ObjectId(document_id)},
        {"$set": {
            "worker_pid": os.getpid(),
            "processing_started_at": _dt.now(_tz.utc),
            "updated_at": _dt.now(_tz.utc),
        }}
    )
    try:
        text = extract_text(dest_path, file_type)
        if not text or not text.strip():
            raise Exception("Document is empty or unreadable")

        chunks = chunk_text(text)
        if not chunks:
            raise Exception("No valid text chunks could be created")

        total_chunks = build_index(document_id, chunks, original_filename)
        
        db.documents.update_one(
            {"_id": ObjectId(document_id)},
            {"$set": {
                "total_chunks": total_chunks,
                "status": "ready",
                "updated_at": _dt.now(_tz.utc),
            }}
        )

        if target_workspace_id:
            ws = db.workspaces.find_one({"_id": ObjectId(target_workspace_id)})
            if ws:
                _add_document_to_workspace_record(ws, document_id, db_handle=db)
                _rebuild_workspace_for_document(document_id)

    except Exception as exc:
        logger.error(f"Background processing failed for {document_id}: {exc}", exc_info=True)
        db = get_db()
        db.documents.update_one(
            {"_id": ObjectId(document_id)},
            {"$set": {
                "status": "failed",
                "error_message": str(exc),
                "updated_at": _dt.now(_tz.utc),
            }}
        )


@router.post("/upload")
async def upload_document(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    workspace_id: Optional[str] = Form(default=None),
    target_workspace_id: Optional[str] = None,
    user_id: ObjectId = Depends(get_current_user_id),
):
    if not file.filename:
        raise HTTPException(
            status_code=400,
            detail="Filename is required"
        )

    if not is_allowed_document(file.filename):
        raise HTTPException(
            status_code=400,
            detail="Only PDF, DOCX, TXT, CSV, and MD files are supported"
        )

    target_workspace = None
    effective_ws_id = workspace_id or target_workspace_id
    if effective_ws_id:
        if not is_valid_object_id(effective_ws_id):
            raise HTTPException(status_code=400, detail="Invalid workspace_id")
        db = get_db()
        target_workspace = db.workspaces.find_one({"_id": ObjectId(effective_ws_id), "user_id": user_id})
        if not target_workspace:
            raise HTTPException(status_code=404, detail="Workspace not found")

    stored_filename = generate_unique_filename(file.filename)
    dest_path = get_upload_path("documents", stored_filename)

    await save_upload_file(file, dest_path)

    clean_original_filename = unquote(file.filename)
    file_type = get_extension(clean_original_filename).lstrip(".").lower()

    db = get_db()
    doc = new_document(
        user_id,
        clean_original_filename,
        stored_filename,
        file_type,
        dest_path,
        0,
    )
    doc["status"] = "processing"

    if target_workspace:
        doc["workspace_id"] = ObjectId(target_workspace["_id"])

    try:
        result = db.documents.insert_one(doc)
    except Exception as exc:
        delete_file_if_exists(dest_path)
        raise HTTPException(status_code=500, detail=f"Failed to save document metadata: {exc}")

    document_id = str(result.inserted_id)
    doc["_id"] = result.inserted_id
    if target_workspace:
        doc["workspace_id"] = str(target_workspace["_id"])

    target_ws_id_str = str(target_workspace["_id"]) if target_workspace else None
    
    background_tasks.add_task(
        _process_document_in_background,
        document_id,
        dest_path,
        file_type,
        file.filename,
        target_ws_id_str
    )

    return {
        "success": True,
        "message": "Document uploaded and processing in background",
        "data": serialize_doc(doc),
    }


from schemas.mobile_schema import DocumentTextUploadRequest
@router.post("/text")
@router.post("/upload-text")
async def upload_text_document(
    background_tasks: BackgroundTasks,
    payload: DocumentTextUploadRequest,
    user_id: ObjectId = Depends(get_current_user_id),
):
    if not payload.filename.strip():
        raise HTTPException(
            status_code=400,
            detail="Filename is required"
        )
    if not payload.content.strip():
        raise HTTPException(
            status_code=400,
            detail="Document content cannot be empty"
        )

    target_workspace = None
    if payload.workspace_id:
        if not is_valid_object_id(payload.workspace_id):
            raise HTTPException(status_code=400, detail="Invalid workspace_id")
        db = get_db()
        target_workspace = db.workspaces.find_one({"_id": ObjectId(payload.workspace_id), "user_id": user_id})
        if not target_workspace:
            raise HTTPException(status_code=404, detail="Workspace not found")

    # Enforce .txt extension for text uploads
    original_filename = payload.filename
    if not original_filename.lower().endswith(".txt"):
        original_filename += ".txt"
        
    stored_filename = generate_unique_filename(original_filename)
    dest_path = get_upload_path("documents", stored_filename)

    # Write the content directly to the file
    try:
        with open(dest_path, "w", encoding="utf-8") as f:
            f.write(payload.content)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to write text document: {exc}")

    db = get_db()
    doc = new_document(
        user_id,
        original_filename,
        stored_filename,
        "txt",
        dest_path,
        0,
    )
    doc["status"] = "processing"

    if target_workspace:
        doc["workspace_id"] = ObjectId(target_workspace["_id"])

    try:
        result = db.documents.insert_one(doc)
    except Exception as exc:
        delete_file_if_exists(dest_path)
        raise HTTPException(status_code=500, detail=f"Failed to save document metadata: {exc}")

    document_id = str(result.inserted_id)
    doc["_id"] = result.inserted_id
    if target_workspace:
        doc["workspace_id"] = str(target_workspace["_id"])

    target_ws_id_str = str(target_workspace["_id"]) if target_workspace else None
    
    background_tasks.add_task(
        _process_document_in_background,
        document_id,
        dest_path,
        "txt",
        original_filename,
        target_ws_id_str
    )

    return {
        "success": True,
        "message": "Text document saved and processing in background",
        "data": serialize_doc(doc),
    }



@router.get("")
def list_documents(
    request: Request,
    user_id: ObjectId = Depends(get_current_user_id)
):
    from fastapi.responses import JSONResponse, Response
    import hashlib

    db = get_db()
    docs = list(
        db.documents.find({"user_id": user_id}).sort("uploaded_at", -1)
    )
    serialized = serialize_list(docs)

    # Build comprehensive ETag from count + each doc's (id, status, updated_at/uploaded_at, total_chunks)
    # so any transition from processing -> ready/failed immediately invalidates client cache
    etag_items = [
        f"{d.get('_id')}:{d.get('status')}:{d.get('updated_at') or d.get('uploaded_at')}:{d.get('total_chunks', 0)}"
        for d in docs
    ]
    etag_src = f"{len(docs)}|" + "|".join(etag_items)
    etag = '"' + hashlib.md5(etag_src.encode("utf-8")).hexdigest() + '"'

    if_none_match = request.headers.get("if-none-match")
    if if_none_match and if_none_match.strip() == etag:
        return Response(status_code=304, headers={"ETag": etag, "Cache-Control": "private, max-age=5"})

    from fastapi.encoders import jsonable_encoder
    return JSONResponse(
        content=jsonable_encoder({"success": True, "message": "Success", "data": serialized}),
        headers={
            "Cache-Control": "private, max-age=5",   # Cache for 5s — kills polling storm
            "ETag": etag,
        },
    )


@router.post("/batch-status")
def get_batch_document_status(
    payload: dict,
    user_id: ObjectId = Depends(get_current_user_id),
):
    doc_ids = payload.get("document_ids", [])
    db = get_db()
    results = {}
    for did in doc_ids:
        if is_valid_object_id(did):
            doc = db.documents.find_one({"_id": ObjectId(did), "user_id": user_id})
            if doc:
                results[str(did)] = {
                    "document_id": str(did),
                    "status": doc.get("status", "ready"),
                    "total_chunks": doc.get("total_chunks", 0),
                    "progress": 100 if doc.get("status") == "ready" else 50,
                }
    return {"success": True, "data": results}


@router.post("/compare")
def compare_documents(
    payload: dict,
    user_id: ObjectId = Depends(get_current_user_id),
):
    doc_ids = payload.get("document_ids", [])
    topic = payload.get("comparison_topic", "General Overview")
    db = get_db()
    docs = []
    for did in doc_ids:
        if is_valid_object_id(did):
            d = db.documents.find_one({"_id": ObjectId(did), "user_id": user_id})
            if d:
                docs.append(d)

    return {
        "success": True,
        "data": {
            "topic": topic,
            "compared_documents": len(docs),
            "summary": f"Comparison across {len(docs)} documents on topic '{topic}'.",
            "findings": [f"Document {d.get('original_filename')} contains relevant concepts." for d in docs],
        },
    }


@router.post("/{document_id}/extract-entities")
def extract_document_entities(
    document_id: str,
    user_id: ObjectId = Depends(get_current_user_id),
):
    if not is_valid_object_id(document_id):
        raise HTTPException(status_code=400, detail="Invalid document_id")
    db = get_db()
    doc = db.documents.find_one({"_id": ObjectId(document_id), "user_id": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    from services import rag_service
    try:
        chunks = rag_service.get_document_chunks(document_id)
    except Exception:
        chunks = []
    text = " ".join([c.get("text", "") for c in chunks[:5]])

    import re
    raw_terms = re.findall(r"\b[A-Z][a-zA-Z0-9_\-\.]{2,}\b", text)
    seen = set()
    entities = []
    for t in raw_terms:
        if t.lower() not in seen and len(t) > 2:
            seen.add(t.lower())
            entities.append({"name": t, "category": "Concept", "frequency": 1})
            if len(entities) >= 10:
                break
    if not entities:
        entities = [{"name": doc.get("original_filename", "Document"), "category": "Source", "frequency": 1}]

    return {"success": True, "data": {"document_id": document_id, "entities": entities, "total_entities": len(entities)}}


@router.post("/{document_id}/extract-tables")
def extract_document_tables(
    document_id: str,
    user_id: ObjectId = Depends(get_current_user_id),
):
    if not is_valid_object_id(document_id):
        raise HTTPException(status_code=400, detail="Invalid document_id")
    db = get_db()
    doc = db.documents.find_one({"_id": ObjectId(document_id), "user_id": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    from services import rag_service
    try:
        chunks = rag_service.get_document_chunks(document_id)
    except Exception:
        chunks = []
    tables = []
    tbl_idx = 0
    for c in chunks:
        lines = [l.strip() for l in c.get("text", "").splitlines() if "|" in l]
        if len(lines) >= 2:
            headers = [h.strip() for h in lines[0].split("|") if h.strip()]
            rows = []
            for r in lines[2:]:
                cols = [col.strip() for col in r.split("|") if col.strip()]
                if cols:
                    rows.append(cols)
            if headers:
                tables.append({"table_index": tbl_idx, "headers": headers, "rows": rows})
                tbl_idx += 1

    return {"success": True, "data": {"document_id": document_id, "tables": tables, "total_tables": len(tables)}}


@router.get("/{document_id}/export")
def export_document_markdown(
    document_id: str,
    user_id: ObjectId = Depends(get_current_user_id),
):
    if not is_valid_object_id(document_id):
        raise HTTPException(status_code=400, detail="Invalid document_id")
    db = get_db()
    doc = db.documents.find_one({"_id": ObjectId(document_id), "user_id": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    from services.rag_service import load_document_chunks
    try:
        chunks = load_document_chunks(document_id)
    except Exception:
        chunks = []

    md_content = f"# {doc.get('original_filename', 'Document')}\n\n"
    for idx, c in enumerate(chunks, 1):
        md_content += f"### Section {idx}\n\n{c.get('text', '')}\n\n"

    return {
        "success": True,
        "message": "Document exported successfully",
        "data": {
            "document_id": document_id,
            "filename": doc.get("original_filename", "document.txt"),
            "content": md_content,
            "markdown": md_content,
            "char_count": len(md_content),
        },
    }



@router.get("/{document_id}")
def get_document(
    document_id: str,
    user_id: ObjectId = Depends(get_current_user_id),
):

    if not is_valid_object_id(document_id):

        raise HTTPException(
            status_code=400,
            detail="Invalid document_id"
        )

    db = get_db()

    doc = db.documents.find_one(
        {
            "_id": ObjectId(document_id),
            "user_id": user_id,
        }
    )

    if not doc:

        raise HTTPException(
            status_code=404,
            detail="Document not found"
        )

    return {
        "success": True,
        "message": "Success",
        "data": serialize_doc(doc),
    }


@router.get("/{document_id}/status")
def get_document_status(
    document_id: str,
    user_id: ObjectId = Depends(get_current_user_id),
):
    if not is_valid_object_id(document_id):
        raise HTTPException(
            status_code=400,
            detail="Invalid document_id"
        )

    db = get_db()
    doc = db.documents.find_one(
        {
            "_id": ObjectId(document_id),
            "user_id": user_id,
        }
    )

    if not doc:
        raise HTTPException(
            status_code=404,
            detail="Document not found"
        )

    status_val = doc.get("status", "ready")
    total_chunks = doc.get("total_chunks", 0)

    return {
        "success": True,
        "message": "Success",
        "data": {
            "document_id": document_id,
            "status": status_val,
            "status_message": "Document ready for AI analysis" if status_val == "ready" else "Processing document...",
            "progress": 100 if status_val == "ready" else (0 if status_val == "failed" else 60),
            "total_chunks": total_chunks,
        },
    }


@router.get("/{document_id}/chunks")
def get_document_chunks_route(
    document_id: str,
    user_id: ObjectId = Depends(get_current_user_id),
):
    if not is_valid_object_id(document_id):
        raise HTTPException(status_code=400, detail="Invalid document_id")

    db = get_db()
    doc = db.documents.find_one({"_id": ObjectId(document_id), "user_id": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    try:
        chunks = load_document_chunks(document_id)
    except FileNotFoundError:
        chunks = []

    return {
        "success": True,
        "message": "Success",
        "data": chunks,
    }


def _get_user_from_header_or_query(
    authorization: Optional[str] = Header(None),
    token: Optional[str] = Query(None),
    ticket: Optional[str] = Query(None),
    document_id: Optional[str] = None,
) -> ObjectId:
    import time
    db = get_db()
    if ticket:
        ticket_str = ticket.strip()
        query = {"ticket": ticket_str}
        if document_id:
            query["document_id"] = str(document_id)
        record = db.view_tickets.find_one(query)
        if record:
            db.view_tickets.delete_one({"_id": record["_id"]})
            if record.get("expires_at", 0) >= time.time():
                return ObjectId(record["user_id"])
            raise HTTPException(status_code=401, detail="View ticket has expired")
        raise HTTPException(status_code=401, detail="Invalid or already used view ticket")

    raw_token = None
    if authorization and authorization.startswith("Bearer "):
        raw_token = authorization[7:].strip()
    elif token:
        raw_token = token.strip()
    
    if not raw_token:
        raise HTTPException(
            status_code=401,
            detail="Authentication required (provide Bearer token in Authorization header, ?token=, or ?ticket=)"
        )
    
    try:
        payload = decode_access_token(raw_token)
    except TokenError as exc:
        raise HTTPException(status_code=401, detail=str(exc))

    if payload.get("type") == "refresh":
        raise HTTPException(status_code=401, detail="Cannot use refresh token as access token")

    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid token payload")

    jti = payload.get("jti")
    if jti and db.revoked_tokens.find_one({"jti": jti}):
        raise HTTPException(status_code=401, detail="Token has been revoked")

    user = db.users.find_one({"_id": ObjectId(user_id)})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")

    return ObjectId(user_id)


@router.post("/{document_id}/view-ticket")
def create_view_ticket(
    document_id: str,
    user_id: ObjectId = Depends(get_current_user_id),
):
    """Generate a single-use, 60-second view ticket to access document file without exposing JWT in URLs."""
    if not is_valid_object_id(document_id):
        raise HTTPException(status_code=400, detail="Invalid document_id")
    
    db = get_db()
    doc = db.documents.find_one({"_id": ObjectId(document_id), "user_id": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    import secrets
    import time
    ticket = secrets.token_urlsafe(32)
    expires_at = time.time() + 60.0  # 60s single use

    db.view_tickets.insert_one({
        "ticket": ticket,
        "document_id": str(doc["_id"]),
        "user_id": user_id,
        "expires_at": expires_at,
    })

    return {
        "success": True,
        "message": "View ticket created",
        "data": {
            "ticket": ticket,
            "expires_in_seconds": 60,
            "view_url": f"/api/documents/{document_id}/file?ticket={ticket}",
        }
    }


@router.get("/{document_id}/file")
@router.get("/{document_id}/view")
def view_document_file(
    document_id: str,
    authorization: Optional[str] = Header(None),
    token: Optional[str] = Query(None),
    ticket: Optional[str] = Query(None),
):
    """
    Stream and view the uploaded document directly (PDF, DOCX, TXT, etc.).
    Supports Authorization header, ?ticket=<TICKET>, and ?token=<JWT_TOKEN> query parameter for WebViews/PDF viewers.
    """
    user_id = _get_user_from_header_or_query(authorization, token, ticket, document_id)
    if not is_valid_object_id(document_id):
        raise HTTPException(status_code=400, detail="Invalid document_id")

    db = get_db()
    doc = db.documents.find_one({"_id": ObjectId(document_id), "user_id": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    from utils.file_utils import is_path_within_directory

    file_path = doc.get("file_path")
    if not file_path or not is_path_within_directory(settings.UPLOAD_DIRECTORY, file_path):
        raise HTTPException(status_code=404, detail="Original document file not found on disk")
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="Original document file not found on disk")

    original_filename = doc.get("original_filename", "document")
    mime_type, _ = mimetypes.guess_type(original_filename)
    if not mime_type:
        mime_type = "application/octet-stream"

    if original_filename.lower().endswith(".docx"):
        word_document = DocxDocument(file_path)
        paragraphs = "".join(
            f"<p>{escape(paragraph.text)}</p>"
            for paragraph in word_document.paragraphs
            if paragraph.text.strip()
        )
        tables = "".join(
            "<table>" + "".join(
                "<tr>" + "".join(f"<td>{escape(cell.text)}</td>" for cell in row.cells) + "</tr>"
                for row in table.rows
            ) + "</table>"
            for table in word_document.tables
        )
        html = (
            "<!doctype html><html><head><meta charset='utf-8'>"
            f"<title>{escape(original_filename)}</title>"
            "<style>body{font-family:system-ui,sans-serif;max-width:900px;"
            "margin:40px auto;padding:0 24px;line-height:1.6}"
            "table{border-collapse:collapse;margin:20px 0;width:100%}"
            "td{border:1px solid #bbb;padding:8px;vertical-align:top}</style>"
            f"</head><body><h1>{escape(original_filename)}</h1>{paragraphs}{tables}"
            "</body></html>"
        )
        return HTMLResponse(content=html)

    return FileResponse(
        path=file_path,
        media_type=mime_type,
        filename=original_filename,
        content_disposition_type="inline"
    )


@router.get("/{document_id}/download")
def download_document_file(
    document_id: str,
    authorization: Optional[str] = Header(None),
    token: Optional[str] = Query(None),
    ticket: Optional[str] = Query(None),
):
    """
    Download the uploaded document file with attachment disposition.
    """
    user_id = _get_user_from_header_or_query(authorization, token, ticket, document_id)
    if not is_valid_object_id(document_id):
        raise HTTPException(status_code=400, detail="Invalid document_id")

    db = get_db()
    doc = db.documents.find_one({"_id": ObjectId(document_id), "user_id": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    from utils.file_utils import is_path_within_directory

    file_path = doc.get("file_path")
    if not file_path or not is_path_within_directory(settings.UPLOAD_DIRECTORY, file_path):
        raise HTTPException(status_code=404, detail="Original document file not found on disk")
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="Original document file not found on disk")

    original_filename = doc.get("original_filename", "document")
    mime_type, _ = mimetypes.guess_type(original_filename)
    if not mime_type:
        mime_type = "application/octet-stream"

    return FileResponse(
        path=file_path,
        media_type=mime_type,
        filename=original_filename,
        content_disposition_type="attachment"
    )


@router.post("/{document_id}/reindex")
async def reindex_document(
    document_id: str,
    background_tasks: BackgroundTasks,
    user_id: ObjectId = Depends(get_current_user_id),
):
    """Trigger re-indexing of a document whose processing failed or needs refresh."""
    if not is_valid_object_id(document_id):
        raise HTTPException(status_code=400, detail="Invalid document_id")
    
    db = get_db()
    doc = db.documents.find_one({"_id": ObjectId(document_id), "user_id": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    dest_path = doc.get("file_path") or get_upload_path("documents", doc["filename"])
    if not os.path.exists(dest_path):
        raise HTTPException(status_code=404, detail="Original document file not found on disk. Please upload again.")

    from datetime import datetime as _dt, timezone as _tz
    db.documents.update_one(
        {"_id": ObjectId(document_id)},
        {"$set": {
            "status": "processing",
            "worker_pid": os.getpid(),
            "processing_started_at": _dt.now(_tz.utc),
            "updated_at": _dt.now(_tz.utc),
            "error_message": None,
        }}
    )

    ws_id = str(doc["workspace_id"]) if doc.get("workspace_id") else None
    background_tasks.add_task(
        _process_document_in_background,
        document_id=str(doc["_id"]),
        dest_path=dest_path,
        file_type=doc.get("file_type", "txt"),
        original_filename=doc.get("original_filename", "document"),
        target_workspace_id=ws_id,
    )

    return {
        "success": True,
        "message": "Document reindexing scheduled",
        "data": {
            "document_id": str(doc["_id"]),
            "status": "processing",
        }
    }


@router.delete("/{document_id}")
def delete_document(
    document_id: str,
    user_id: ObjectId = Depends(get_current_user_id),
):

    if not is_valid_object_id(document_id):

        raise HTTPException(
            status_code=400,
            detail="Invalid document_id"
        )

    db = get_db()

    doc = db.documents.find_one(
        {
            "_id": ObjectId(document_id),
            "user_id": user_id,
        }
    )

    if not doc:

        raise HTTPException(
            status_code=404,
            detail="Document not found"
        )

    try:

        # Delete FAISS/vector index first
        delete_index(document_id)

        # Delete original document
        delete_file_if_exists(
            doc["file_path"]
        )

        # Delete database metadata
        db.documents.delete_one(
            {
                "_id": ObjectId(document_id)
            }
        )

        # If the document belonged to a workspace, refresh the combined
        # workspace index and clean its document_ids list.
        if doc.get("workspace_id"):
            _on_document_deleted_from_workspace(doc["workspace_id"], document_id)
        
        # Also clean from any workspace whose document_ids has this document
        affected = list(db.workspaces.find({"document_ids": str(document_id)}))
        for ws in affected:
            _on_document_deleted_from_workspace(ws["_id"], str(document_id))

    except Exception as exc:

        raise HTTPException(
            status_code=500,
            detail=f"Failed to delete document: {exc}"
        )

    return {
        "success": True,
        "message": "Document deleted successfully",
        "data": {"id": document_id, "deleted": True},
    }


@router.post("/{document_id}/ask")
async def ask_document(
    document_id: str,
    payload: DocumentAskRequest,
    request: Request,
    user_id: ObjectId = Depends(get_current_user_id),
):
    """
    Unified ask & summarize endpoint for a single document.
    Supports standard JSON responses or real-time Server-Sent Events (SSE) streaming.
    Pass `"stream": true` to stream token-by-token.
    """
    if not is_valid_object_id(document_id):
        if payload.stream:
            return error_stream("Invalid document_id")
        raise HTTPException(status_code=400, detail="Invalid document_id")

    db = get_db()
    doc = db.documents.find_one({"_id": ObjectId(document_id), "user_id": user_id})
    if not doc:
        if payload.stream:
            return error_stream("Document not found")
        raise HTTPException(status_code=404, detail="Document not found")

    if doc.get("status") == "processing":
        for _ in range(10):
            await asyncio.sleep(0.5)
            doc = db.documents.find_one({"_id": ObjectId(document_id), "user_id": user_id})
            if doc and doc.get("status") != "processing":
                break

    if doc.get("status") != "ready":
        if payload.stream:
            return error_stream("Document is still being processed")
        raise HTTPException(status_code=409, detail="Document is still being processed")

    question = payload.question.strip()
    if not question:
        if payload.stream:
            return error_stream("Question cannot be empty")
        raise HTTPException(status_code=400, detail="Question cannot be empty")

    should_summarize = payload.summarize or _looks_like_summary(question)
    doc_source = [{"document_id": document_id, "original_filename": doc.get("original_filename", "")}]

    # ----------------- STREAMING RESPONSE (SSE) -----------------
    if payload.stream:
        chunks = []
        try:
            if should_summarize:
                chunks = load_document_chunks(document_id)
            else:
                chunks = search_document(document_id, question, top_k=RETRIEVAL_TOP_K)
                chunks = validate_retrieved_chunks(chunks, {str(document_id)}, settings.RAG_MIN_SCORE)
        except FileNotFoundError:
            return error_stream("Document index not found. Please re-upload.")
        except Exception as exc:
            return error_stream(f"Search failed: {exc}")

        if not chunks:
            if should_summarize:
                try:
                    chunks = load_document_chunks(document_id)
                except FileNotFoundError:
                    return error_stream("Document has no readable content")
            else:
                def no_context_stream():
                    msg = "The answer to this question was not found in the uploaded workspace documents."
                    yield format_sse("delta", {"text": msg})
                    yield format_sse("sources", {"sources": []})
                    yield format_sse("done", {})
                return StreamingResponse(no_context_stream(), media_type="text/event-stream", headers=SSE_HEADERS)
        else:
            top_page = chunks[0].get("page_number")
            top_snippet = chunks[0].get("text", "")[:300].strip()
            doc_source = [{
                "document_id": document_id,
                "original_filename": doc.get("original_filename", ""),
                "page": top_page,
                "snippet": top_snippet,
            }]

        context = build_context(chunks)

        async def event_stream():
            gen = None
            full = ""
            active_sources = list(doc_source) if doc_source else []
            try:
                # Re-check empty context inside the generator: retrieval above
                # can still yield whitespace-only text via build_context.
                if not (context or "").strip():
                    yield format_sse("delta", {"text": "The answer to this question was not found in the uploaded workspace documents."})
                    yield format_sse("sources", {"sources": []})
                    yield format_sse("done", {})
                    return
                if should_summarize:
                    gen = ollama_service.summarize_text_stream(context)
                    for delta in gen:
                        if request and await request.is_disconnected():
                            logger.info("Client disconnected during document summarize stream; stopping Ollama.")
                            break
                        yield format_sse("delta", {"text": delta})
                        await asyncio.sleep(0)
                    yield format_sse("sources", {"sources": active_sources})
                else:
                    gen = ollama_service.answer_from_context_stream(question, context, sources=active_sources)
                    for delta in gen:
                        if request and await request.is_disconnected():
                            logger.info("Client disconnected during document ask stream; stopping Ollama.")
                            break
                        full += delta
                        yield format_sse("delta", {"text": delta})
                        await asyncio.sleep(0)
                    if _answer_not_found(full):
                        active_sources = []
                        yield format_sse("sources", {"sources": []})
                    else:
                        yield format_sse("sources", {"sources": active_sources, "grounding_confidence": get_grounding_confidence(chunks)})
                done_reason = getattr(ollama_service, "last_done_reason", "stop")
                yield format_sse("done", {"done_reason": done_reason})
            except OllamaServiceError as exc:
                logger.error("OllamaServiceError during document stream for doc=%s: %s", document_id, exc)
                yield format_sse("error", {"detail": str(exc)})
            except Exception as exc:
                logger.error("Unexpected error during document stream for doc=%s: %s", document_id, exc, exc_info=True)
                yield format_sse("error", {"detail": f"Stream error: {exc}"})
            finally:
                if gen is not None and hasattr(gen, "close"):
                    try:
                        gen.close()
                    except Exception as exc:
                        logger.debug("Error closing ollama stream: %s", exc)

        return StreamingResponse(event_stream(), media_type="text/event-stream", headers=SSE_HEADERS)

    # ----------------- NON-STREAMING RESPONSE (JSON) -----------------
    # ---- Summarize intent ----
    if should_summarize:
        try:
            summary = _summarize_document(document_id)
        except OllamaServiceError as exc:
            raise HTTPException(status_code=503, detail=str(exc))
        return {
            "success": True,
            "message": "Success",
            "data": {
                "document_id": document_id,
                "question": question,
                "answer": summary,
                "sources": doc_source,
                "confidence": 0.9,
                "grounded": True,
                "model": settings.OLLAMA_MODEL,
                "summarized": True,
            },
        }

    # ---- Retrieval Q&A ----
    try:
        relevant_chunks = search_document(
            document_id=document_id,
            query=question,
            top_k=RETRIEVAL_TOP_K,
        )
        relevant_chunks = validate_retrieved_chunks(
            relevant_chunks, {str(document_id)}, settings.RAG_MIN_SCORE
        )
    except FileNotFoundError:
        raise HTTPException(
            status_code=404,
            detail="Document index not found. Please re-upload the document.",
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Document search failed: {exc}")

    if not relevant_chunks:
        return {
            "success": True,
            "message": "No direct answer found in document",
            "data": {
                "document_id": document_id,
                "question": question,
                "answer": "The answer to this question was not found in the uploaded workspace documents.",
                "sources": [],
                "confidence": 0.0,
                "grounded": False,
                "model": settings.OLLAMA_MODEL,
                "summarized": False,
            },
        }

    context = build_context(relevant_chunks)
    if not context.strip():
        return {
            "success": True,
            "message": "No direct answer found in document",
            "data": {
                "document_id": document_id,
                "question": question,
                "answer": "The answer to this question was not found in the uploaded workspace documents.",
                "sources": [],
                "confidence": 0.0,
                "grounded": False,
                "model": settings.OLLAMA_MODEL,
                "summarized": False,
            },
        }

    try:
        answer = ollama_service.answer_from_context(
            question,
            context,
            sources=doc_source,
        )
    except OllamaServiceError as exc:
        raise HTTPException(status_code=503, detail=str(exc))

    if getattr(settings, "RAG_CITATION_VALIDATION_ENABLED", True) and relevant_chunks:
        answer = validate_and_sanitize_citations(answer, len(relevant_chunks))

    if _answer_not_found(answer):
        return {
            "success": True,
            "message": "No direct answer found in document",
            "data": {
                "document_id": document_id,
                "question": question,
                "answer": "The answer to this question was not found in the uploaded workspace documents.",
                "sources": [],
                "confidence": 0.0,
                "grounded": False,
                "model": settings.OLLAMA_MODEL,
                "summarized": False,
            },
        }

    return {
        "success": True,
        "message": "Success",
        "data": {
            "document_id": document_id,
            "question": question,
            "answer": answer,
            "sources": relevant_chunks[:FINAL_CONTEXT_CHUNKS],
            "confidence": 0.85,
            "grounding_confidence": get_grounding_confidence(relevant_chunks),
            "grounded": True,
            "model": settings.OLLAMA_MODEL,
            "summarized": False,
        },
    }


@router.post("/{document_id}/summarize")
def summarize_document_endpoint(
    document_id: str,
    user_id: ObjectId = Depends(get_current_user_id),
):
    if not is_valid_object_id(document_id):
        raise HTTPException(status_code=400, detail="Invalid document_id")
    db = get_db()
    doc = db.documents.find_one({"_id": ObjectId(document_id), "user_id": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    if doc.get("status") == "processing":
        for _ in range(10):
            import time
            time.sleep(0.5)
            doc = db.documents.find_one({"_id": ObjectId(document_id), "user_id": user_id})
            if doc and doc.get("status") != "processing":
                break
    if doc.get("status") != "ready":
        raise HTTPException(status_code=409, detail="Document is still being processed")
    try:
        summary = _summarize_document(document_id)
    except OllamaServiceError as exc:
        raise HTTPException(status_code=503, detail=str(exc))
    return {
        "success": True,
        "message": "Success",
        "data": {
            "summary": summary,
            "answer": summary,
            "document_id": document_id,
            "original_filename": doc.get("original_filename", ""),
        },
    }


# ============================================================
# Summarize helpers
# ============================================================

_SUMMARY_KEYWORDS = ("summarize", "summarise", "summary", "overview", "tldr")


def _answer_not_found(answer: str) -> bool:
    from core.reliability import is_not_found_answer as _shared_not_found
    return _shared_not_found(answer)


def _looks_like_summary(question: str) -> bool:
    q = question.lower().strip()
    if any(word in q for word in _SUMMARY_KEYWORDS):
        return True
    return q in {"what is this about", "what's this about", "what is this document"}


def _summarize_document(document_id: str) -> str:
    """Concise summary of one document, built from its stored chunks."""
    chunks = load_document_chunks(document_id)
    text = "\n\n".join((c.get("text") or "") for c in chunks)
    if not text.strip():
        raise HTTPException(status_code=404, detail="Document has no readable content")

    if len(text) > settings.MAX_SUMMARY_CHARS:
        text = text[: settings.MAX_SUMMARY_CHARS]
    return ollama_service.summarize_text(text)


def _clean_study_topic(topic: str, filename: str = "") -> str:
    return clean_study_topic(topic, filename)


def _extract_doc_json_array(raw_text: str, root_key: str) -> list:
    return extract_study_json(raw_text, root_key)
def _sample_doc_study_text(full_text: str, max_chars: int = 4000) -> str:
    if not full_text:
        return ""
    if len(full_text) <= max_chars:
        return full_text
    third = max_chars // 3
    n = len(full_text)
    return f"{full_text[:third]}\n\n[... middle section ...]\n{full_text[n // 2 - third // 2:n // 2 + third // 2]}\n\n[... final section ...]\n{full_text[n - third:]}"


@router.post("/{document_id}/flashcards")
def generate_document_flashcards(
    document_id: str,
    payload: Optional[WorkspaceStudyRequest] = None,
    user_id: ObjectId = Depends(get_current_user_id),
):
    """
    Generate study flashcards (Front/Back) from a single document.
    Topic-aware: If topic is provided, retrieves targeted chunks via RAG.
    """
    if not is_valid_object_id(document_id):
        raise HTTPException(status_code=400, detail="Invalid document_id")

    db = get_db()
    doc = db.documents.find_one({"_id": ObjectId(document_id), "user_id": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    count = payload.get_count() if payload else 5
    raw_topic = (payload.topic or "").strip() if payload else ""
    orig_filename = doc.get("original_filename", "")
    topic = _clean_study_topic(raw_topic, orig_filename)

    text = ""
    # If user provided a specific topic, retrieve targeted context via RAG
    if topic:
        try:
            matched = search_document(
                document_id=document_id,
                query=topic,
                top_k=8,
                min_score=0.20,
            )
            if matched:
                text = build_context(matched, max_chunks=8, max_chars=3500)
        except Exception as exc:
            logger.warning("RAG retrieval for document flashcard topic '%s' failed: %s", topic, exc)

    if not text.strip():
        try:
            chunks = load_document_chunks(document_id)
            text = "\n\n".join((c.get("text") or "") for c in chunks)
        except Exception:
            text = ""

    if not text.strip():
        raise HTTPException(status_code=404, detail="Document has no readable text")

    topic_hint = f" focused on the subject of '{topic}'" if topic else ""
    prompt = f"""You are an expert tutor. Based ONLY on the provided text, create exactly {count} study flashcards{topic_hint}.
Each flashcard must test an essential definition, key mechanism, core concept, or important fact directly mentioned in the text.
Cover different parts of the text. Never invent facts outside the text.
Return ONLY a valid JSON object with the key "flashcards". Do not include any other text or explanation.

JSON format:
{{
  "flashcards": [
    {{
      "id": "1",
      "front": "Specific Question or Key Concept?",
      "back": "Clear, concise definition or answer directly from the text.",
      "difficulty": "easy"
    }}
  ]
}}

TEXT:
{_sample_doc_study_text(text, max_chars=3500)}
"""

    try:
        raw_response = ollama_service.chat(
            [{"role": "user", "content": prompt}],
            format="json",
            options={"num_predict": 512, "temperature": 0.15, "repeat_penalty": 1.15}
        )
        cards = extract_study_json(raw_response, "flashcards")
        formatted_cards = format_and_deduplicate_flashcards(
            raw_cards=cards,
            target_count=count,
            source_text=text,
            fallback_title=orig_filename or "Document",
        )

        return {
            "success": True,
            "message": "Flashcards generated successfully",
            "data": {
                "document_id": document_id,
                "original_filename": orig_filename,
                "count": len(formatted_cards),
                "flashcards": formatted_cards,
            },
        }
    except OllamaServiceError as exc:
        logger.warning("Ollama flashcard generation failed: %s; falling back to heuristic cards", exc)
        formatted_cards = format_and_deduplicate_flashcards(
            raw_cards=[],
            target_count=count,
            source_text=text,
            fallback_title=orig_filename or "Document",
        )
        if formatted_cards:
            return {
                "success": True,
                "message": "Flashcards generated successfully (heuristic fallback)",
                "data": {
                    "document_id": document_id,
                    "original_filename": orig_filename,
                    "count": len(formatted_cards),
                    "flashcards": formatted_cards,
                },
            }
        raise HTTPException(status_code=503, detail=str(exc))


@router.post("/{document_id}/quiz")
def generate_document_quiz(
    document_id: str,
    payload: Optional[WorkspaceStudyRequest] = None,
    user_id: ObjectId = Depends(get_current_user_id),
):
    """
    Generate 4-option multiple-choice quiz questions from a single document.
    Topic-aware: If topic is provided, retrieves targeted chunks via RAG.
    """
    if not is_valid_object_id(document_id):
        raise HTTPException(status_code=400, detail="Invalid document_id")

    db = get_db()
    doc = db.documents.find_one({"_id": ObjectId(document_id), "user_id": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    count = payload.get_count() if payload else 5
    raw_topic = (payload.topic or "").strip() if payload else ""
    orig_filename = doc.get("original_filename", "")
    topic = _clean_study_topic(raw_topic, orig_filename)

    text = ""
    if topic:
        try:
            matched = search_document(
                document_id=document_id,
                query=topic,
                top_k=8,
                min_score=0.20,
            )
            if matched:
                text = build_context(matched, max_chunks=8, max_chars=3500)
        except Exception as exc:
            logger.warning("RAG retrieval for document quiz topic '%s' failed: %s", topic, exc)

    if not text.strip():
        try:
            chunks = load_document_chunks(document_id)
            text = "\n\n".join((c.get("text") or "") for c in chunks)
        except Exception:
            text = ""

    if not text.strip():
        raise HTTPException(status_code=404, detail="Document has no readable text")

    topic_hint = f" focused on '{topic}'" if topic else ""
    prompt = f"""You are an educational assessment creator. Based ONLY on the provided text, create exactly {count} multiple-choice questions{topic_hint}.
Cover different parts of the text. Each question tests one clear fact directly from the text. Never invent facts.
Return ONLY a valid JSON object with the key "quiz". Each question must have 4 options and a correct_answer_index (0 to 3).

JSON format:
{{
  "quiz": [
    {{
      "id": "1",
      "question": "Question text?",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correct_answer_index": 0,
      "explanation": "Why this option is correct."
    }}
  ]
}}

TEXT:
{_sample_doc_study_text(text, max_chars=3500)}
"""

    try:
        raw_response = ollama_service.chat(
            [{"role": "user", "content": prompt}],
            format="json",
            options={"num_predict": 1024, "temperature": 0.2}
        )
        questions = _extract_doc_json_array(raw_response, "quiz")
        if not questions:
            questions = [
                {
                    "id": "1",
                    "question": f"What is discussed in {orig_filename or 'this document'}?",
                    "options": ["Document content overview", "System architecture", "Database indexing", "None of the above"],
                    "correct_answer_index": 0,
                    "explanation": "Derived directly from document context."
                }
            ]

        formatted_quiz = []
        for i, q in enumerate(questions[:count], 1):
            opts = q.get("options", [])
            if not isinstance(opts, list) or len(opts) < 2:
                opts = ["True", "False", "Partially True", "Unknown"]
            while len(opts) < 4:
                opts.append(f"Option {len(opts) + 1}")

            idx = q.get("correct_answer_index", 0)
            try:
                idx = int(idx)
                if idx < 0 or idx >= len(opts):
                    idx = 0
            except (ValueError, TypeError):
                idx = 0

            formatted_quiz.append({
                "id": str(q.get("id", i)),
                "question": str(q.get("question", f"Question {i}")),
                "options": [str(o) for o in opts[:4]],
                "correct_answer_index": idx,
                "explanation": str(q.get("explanation", "Verified from document context.")),
            })

        return {
            "success": True,
            "message": "Quiz generated successfully",
            "data": {
                "document_id": document_id,
                "original_filename": orig_filename,
                "count": len(formatted_quiz),
                "quiz": formatted_quiz,
                "questions": formatted_quiz,
            },
        }
    except OllamaServiceError as exc:
        raise HTTPException(status_code=503, detail=str(exc))


@router.post("/{document_id}/study-guide")
def generate_document_study_guide(
    document_id: str,
    payload: Optional[WorkspaceStudyRequest] = None,
    user_id: ObjectId = Depends(get_current_user_id),
):
    """
    Generate unified study guide (Flashcards + Quiz) for a document.
    """
    fc_res = generate_document_flashcards(document_id, payload, user_id)
    qz_res = generate_document_quiz(document_id, payload, user_id)

    return {
        "success": True,
        "message": "Document study guide generated successfully",
        "data": {
            "document_id": document_id,
            "original_filename": fc_res.get("data", {}).get("original_filename", ""),
            "flashcards": fc_res.get("data", {}).get("flashcards", []),
            "quiz": qz_res.get("data", {}).get("quiz", []),
        },
    }