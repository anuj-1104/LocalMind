import asyncio
from datetime import datetime, timezone
import logging
import re
from typing import List, Optional, Tuple

logger = logging.getLogger("localmind")

from fastapi import APIRouter, HTTPException, Depends, UploadFile, File, BackgroundTasks, Request
from fastapi.responses import StreamingResponse
from core.sse import format_sse, error_stream, SSE_HEADERS
# pyrefly: ignore [missing-import]
from bson import ObjectId

from database import get_db
from dependencies import get_current_user_id
from config import settings
from core.reliability import (
    NO_CONTEXT_RESPONSE,
    calculate_confidence as _calculate_confidence,
    get_grounding_confidence,
    sanitize_filename_for_prompt,
    validate_and_sanitize_citations,
    validate_retrieved_chunks,
)
from models.workspace_model import new_workspace
from schemas.workspace_schema import (
    WorkspaceCreateRequest,
    WorkspaceUpdateRequest,
    WorkspaceAskRequest,
    WorkspaceSummarizeRequest,
    WorkspaceStudyRequest,
)

from services import rag_service
from services.ollama_service import ollama_service, OllamaServiceError
from utils.study_utils import (
    clean_study_topic,
    extract_study_json,
    normalize_flashcard,
    generate_heuristic_flashcards,
    format_and_deduplicate_flashcards,
)


from utils.object_id import (
    serialize_doc,
    serialize_list,
    is_valid_object_id,
)

router = APIRouter(prefix="/api/workspaces", tags=["Workspaces"])

MAX_CONTEXT_CHARS = settings.MAX_CONTEXT_CHARS

_GENERAL_SUMMARY_PHRASES = {
    "summary",
    "summarize",
    "summarise",
    "overview",
    "tl;dr",
    "tldr",
    "summarize all",
    "summarize everything",
    "summarize workspace",
    "workspace summary",
    "summarize documents",
    "document summary",
    "give me a summary",
    "give summary",
    "brief summary",
    "workspace overview",
    "what is this about",
    "what's this about",
    "what is this document",
    "what are these documents",
    "tell me what this is about",
    "summarize this",
    "summarize these",
    "summarize the workspace",
    "summarize this workspace",
    "summarize all files",
    "summary of workspace",
    "whole workspace summary",
}


def _looks_like_summary(question: str) -> bool:
    q = (question or "").lower().strip().rstrip(".?!")
    if q in _GENERAL_SUMMARY_PHRASES:
        return True
    has_summary = any(s in q for s in ["summar", "overview", "tldr", "tl;dr", "gist", "core themes", "essential takeaways", "main takeaway", "executive summary"])
    is_all_scope = any(scope in q for scope in [
        "all doc", "all file", "all document", "these doc", "this all doc",
        "entire workspace", "whole workspace", "all of these", "everything",
        "workspace document", "workspace file", "uploaded document", "attached document",
        "the workspace", "in this workspace", "in the workspace"
    ])
    if has_summary and (is_all_scope or len(q.split()) <= 5):
        return True
    if re.match(r"^(?:please\s+)?(?:provide|give\s+me|generate|show)\s+(?:an?\s+)?(?:executive\s+)?(?:summary|overview)\b", q):
        return True
    return False


def _looks_like_flashcard_request(question: str) -> bool:
    q = (question or "").lower().strip().rstrip(".?!")
    patterns = (
        r"\b(?:flashcards?|study\s+deck|active\s+recall|anki\s+card|revision\s+card)\b",
        r"\b(?:generate|create|make)\s+(?:\d+\s+)?(?:study\s+)?flashcards?\b",
    )
    return any(re.search(p, q) for p in patterns)


def _looks_like_quiz_request(question: str) -> bool:
    q = (question or "").lower().strip().rstrip(".?!")
    patterns = (
        r"\b(?:quiz|practice\s+quiz|test\s+prep\s+quiz|multiple\s+choice|mcqs?|practice\s+questions?|exam\s+questions?)\b",
        r"\b(?:generate|create|make)\s+(?:\d+[-\s]question\s+)?(?:test\s+prep\s+)?quiz\b",
    )
    return any(re.search(p, q) for p in patterns)


def _looks_like_study_guide_request(question: str) -> bool:
    q = (question or "").lower().strip().rstrip(".?!")
    patterns = (
        r"\b(?:study\s+guide|revision\s+guide|exam\s+takeaways|cheat\s+sheet|comprehensive\s+notes)\b",
        r"\b(?:generate|create|make)\s+(?:a\s+)?(?:comprehensive\s+)?(?:structured\s+)?study\s+guide\b",
    )
    return any(re.search(p, q) for p in patterns)


def _looks_like_document_list_request(text: str) -> bool:
    t = (text or "").lower().strip()
    if _looks_like_summary(t):
        return False
    list_patterns = (
        r"^(what|which)\s+(documents?|files?)\s+(do\s+i\s+have|are\s+in\s+this\s+workspace|are\s+attached|are\s+uploaded|exist|are\s+there)\b",
        r"^(show|list|display)\s+me\s+(all\s+)?(documents?|files?)\b",
        r"^(list|show|display)\s+(all\s+)?(documents?|files?)\b",
        r"^(are\s+there\s+any|can\s+you\s+show\s+me\s+the)\s+(documents?|files?)\b",
    )
    return any(re.match(pattern, t) for pattern in list_patterns)


def _looks_like_greeting(text: str) -> bool:
    t = (text or "").lower().strip().rstrip(".?!")
    if not t:
        return False
    greeting_pattern = r"^(?:h+i+|h+e+y+|h+e+l+l+o+|h+l+o+|h+a+i+|yo|hola|namaste|good\s+(?:morning|afternoon|evening))(?:\s+(?:there|friend|everyone|i|all|bro|sir|mam))?[\s!.]*$"
    if re.match(greeting_pattern, t):
        return True
    common_greetings = {
        "hi", "hello", "hey", "hola", "namaste", "good morning", "good afternoon", "good evening",
        "who are you", "what can you do", "help",
    }
    return t in common_greetings


def _looks_like_explicit_document_query(text: str) -> bool:
    t = (text or "").lower().strip()
    doc_markers = (
        "in this document", "in the document", "in these documents", "in this file",
        "in the file", "in these files", "in my resume", "in the resume", "in this pdf",
        "according to the document", "according to the file", "from the document",
        "from the file", "in this workspace", "in the workspace", "uploaded document",
        "in this project", "page ", "mentioned in the document", "written in the file",
        "does the document", "does the file", "in the uploaded", "this document"
    )
    return any(marker in t for marker in doc_markers)

def _sample_study_text(full_text: str, max_chars: int = 4000) -> str:
    if not full_text:
        return ""
    if len(full_text) <= max_chars:
        return full_text
    third = max_chars // 3
    n = len(full_text)
    head = full_text[:third]
    mid_start = max(0, n // 2 - third // 2)
    mid = full_text[mid_start:mid_start + third]
    tail = full_text[n - third:]
    return f"{head}\n\n[... middle section ...]\n{mid}\n\n[... final section ...]\n{tail}"


def _get_owned_workspace(workspace_id: str, user_id: ObjectId):
    db = get_db()
    if not is_valid_object_id(workspace_id):
        raise HTTPException(status_code=400, detail="Invalid workspace_id")
    workspace = db.workspaces.find_one({"_id": ObjectId(workspace_id), "user_id": user_id})
    if not workspace:
        raise HTTPException(status_code=404, detail="Workspace not found")
    return workspace


def _ensure_ready_workspace(workspace: dict):
    if workspace.get("status") not in (None, "ready"):
        raise HTTPException(status_code=409, detail="Workspace is still being processed")


def _track_workspace_change(workspace_id: str):
    db = get_db()
    db.workspaces.update_one(
        {"_id": ObjectId(workspace_id)},
        {"$set": {"updated_at": datetime.now(timezone.utc)}},
    )


def _get_workspace_documents(workspace_id: str) -> List[dict]:
    """Return document metadata rows currently attached to the workspace."""
    if not is_valid_object_id(workspace_id):
        return []
    db = get_db()
    workspace = db.workspaces.find_one({"_id": ObjectId(workspace_id)})
    if not workspace:
        return []

    raw_ids = workspace.get("document_ids") or []
    doc_object_ids = [ObjectId(d) for d in raw_ids if is_valid_object_id(d)]

    or_clauses = [
        {"workspace_id": ObjectId(workspace_id)},
        {"workspace_id": str(workspace_id)},
    ]
    if doc_object_ids:
        or_clauses.append({"_id": {"$in": doc_object_ids}})

    docs = list(db.documents.find({"$or": or_clauses}).sort("uploaded_at", -1))
    out = []
    for doc in docs:
        if doc.get("status") != "ready":
            continue
        out.append(
            {
                "document_id": str(doc["_id"]),
                "original_filename": doc.get("original_filename", "Document"),
                "file_type": doc.get("file_type", "txt"),
                "total_chunks": doc.get("total_chunks", 0),
                "status": doc.get("status", "ready"),
            }
        )
    return out


def _refresh_workspace_index(workspace_id: str):
    """Rebuild the combined FAISS index for a workspace when membership changes."""
    doc_meta = _get_workspace_documents(workspace_id)
    total = rag_service.rebuild_workspace_index(workspace_id, doc_meta)
    db = get_db()
    db.workspaces.update_one(
        {"_id": ObjectId(workspace_id)},
        {"$set": {"total_chunks": total}},
    )
    return total


def _build_context(chunks: List[dict], max_chars: int = MAX_CONTEXT_CHARS) -> Tuple[str, List[dict]]:
    """Join relevant chunks into one context string preserving true relevance order; returns (context, sources)."""
    if not chunks:
        return "", []

    # Preserve true relevance order: top-ranked evidence first
    ordered_chunks = chunks

    sources: dict = {}
    context_parts: List[str] = []
    used = 0
    for chunk in ordered_chunks:
        text = (chunk.get("text") or "").strip()
        if not text:
            continue
        doc_id = chunk.get("document_id")
        name = sanitize_filename_for_prompt(chunk.get("original_filename") or doc_id or "Document")
        chunk_idx = chunk.get("chunk_index")
        actual_page = chunk.get("page_number")
        chunk_display = (chunk_idx + 1) if chunk_idx is not None else 1
        score = chunk.get("score", 0)

        # FIX 3: Do not invent fake page numbers; use Chunk identifier when page_number is absent
        if actual_page is not None:
            tag_header = f"[DOCUMENT: {name} | Page: {actual_page}]"
            src_page = actual_page
        else:
            tag_header = f"[DOCUMENT: {name} | Chunk: {chunk_display}]"
            src_page = None

        tagged_text = f"{tag_header}\n{text}"

        if used + len(tagged_text) > max_chars:
            remain = max_chars - used
            if remain > 300:
                sub = tagged_text[:remain]
                last_period = max(sub.rfind(".\n"), sub.rfind(". "), sub.rfind("\n"), sub.rfind("। "))
                if last_period > 100:
                    sub = sub[:last_period + 1]
                    context_parts.append(sub)
                    used += len(sub)
            break
        context_parts.append(tagged_text)
        used += len(tagged_text)

        key = doc_id or name
        if key not in sources:
            sources[key] = {
                "document_id": doc_id if doc_id else "",
                "original_filename": name,
                "page": src_page,
                "chunk": chunk_display if src_page is None else None,
                "snippet": text[:300].strip(),
                "score": round(float(score), 2) if score else None,
            }
        elif score and (sources[key].get("score") is None or float(score) > float(sources[key]["score"])):
            sources[key]["score"] = round(float(score), 2)
            sources[key]["page"] = src_page
            sources[key]["chunk"] = chunk_display if src_page is None else None
            sources[key]["snippet"] = text[:300].strip()

    ctx = "\n\n---\n\n".join(context_parts)
    source_list = list(sources.values())
    return ctx, source_list



@router.post("")
def create_workspace(
    payload: WorkspaceCreateRequest,
    user_id: ObjectId = Depends(get_current_user_id),
):
    db = get_db()
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Workspace name cannot be empty")

    doc = new_workspace(user_id, name, payload.description)
    result = db.workspaces.insert_one(doc)
    doc["_id"] = result.inserted_id
    return {"success": True, "message": "Workspace created", "data": serialize_doc(doc)}


@router.get("")
def list_workspaces(user_id: ObjectId = Depends(get_current_user_id)):
    db = get_db()
    workspaces = list(db.workspaces.find({"user_id": user_id}).sort("updated_at", -1))
    return {"success": True, "message": "Success", "data": serialize_list(workspaces)}


@router.get("/{workspace_id}")
def get_workspace(workspace_id: str, user_id: ObjectId = Depends(get_current_user_id)):
    workspace = _get_owned_workspace(workspace_id, user_id)
    return {"success": True, "message": "Success", "data": serialize_doc(workspace)}


@router.put("/{workspace_id}")
def update_workspace(
    workspace_id: str,
    payload: WorkspaceUpdateRequest,
    user_id: ObjectId = Depends(get_current_user_id),
):
    _get_owned_workspace(workspace_id, user_id)
    db = get_db()

    update_fields = {}
    if payload.name is not None:
        name = payload.name.strip()
        if not name:
            raise HTTPException(status_code=400, detail="Workspace name cannot be empty")
        update_fields["name"] = name
    if payload.description is not None:
        update_fields["description"] = payload.description
    if update_fields:
        update_fields["updated_at"] = datetime.now(timezone.utc)
        db.workspaces.update_one({"_id": ObjectId(workspace_id)}, {"$set": update_fields})

    workspace = db.workspaces.find_one({"_id": ObjectId(workspace_id)})
    return {"success": True, "message": "Workspace updated", "data": serialize_doc(workspace)}


@router.delete("/{workspace_id}")
def delete_workspace(workspace_id: str, user_id: ObjectId = Depends(get_current_user_id)):
    _get_owned_workspace(workspace_id, user_id)
    db = get_db()

    # Detach documents (they stay in the library).
    db.documents.update_many(
        {"workspace_id": ObjectId(workspace_id)},
        {"$set": {"workspace_id": None}},
    )
    db.workspaces.delete_one({"_id": ObjectId(workspace_id)})
    rag_service.delete_workspace_index(workspace_id)

    return {"success": True, "message": "Workspace deleted", "data": {"id": workspace_id, "deleted": True}}


@router.post("/{workspace_id}/upload")
async def upload_workspace_document_route(
    workspace_id: str,
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    user_id: ObjectId = Depends(get_current_user_id),
):
    _get_owned_workspace(workspace_id, user_id)
    from routers.document_router import upload_document
    return await upload_document(
        background_tasks=background_tasks,
        file=file,
        workspace_id=workspace_id,
        user_id=user_id,
    )


@router.post("/{workspace_id}/backup")
def backup_workspace_route(
    workspace_id: str,
    user_id: ObjectId = Depends(get_current_user_id),
):
    workspace = _get_owned_workspace(workspace_id, user_id)
    doc_meta = _get_workspace_documents(workspace_id)
    return {
        "success": True,
        "message": "Workspace backup created successfully",
        "data": {
            "workspace": serialize_doc(workspace),
            "documents": doc_meta,
            "backup_timestamp": datetime.now(timezone.utc).isoformat(),
            "total_documents": len(doc_meta),
        },
    }


@router.post("/{workspace_id}/documents/{document_id}")
def add_document_to_workspace(
    workspace_id: str,
    document_id: str,
    user_id: ObjectId = Depends(get_current_user_id),
):
    workspace = _get_owned_workspace(workspace_id, user_id)
    if not is_valid_object_id(document_id):
        raise HTTPException(status_code=400, detail="Invalid document_id")

    db = get_db()
    doc = db.documents.find_one({"_id": ObjectId(document_id), "user_id": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    if doc.get("status") == "failed":
        raise HTTPException(status_code=400, detail="Document processing failed")

    attached = [str(d) for d in (workspace.get("document_ids") or [])]
    if document_id not in attached:
        attached.append(document_id)
        db.workspaces.update_one(
            {"_id": ObjectId(workspace_id)},
            {"$set": {"document_ids": attached}},
        )
    db.documents.update_one(
        {"_id": ObjectId(document_id)},
        {"$set": {"workspace_id": ObjectId(workspace_id)}},
    )

    if doc.get("status") == "ready":
        _refresh_workspace_index(workspace_id)
    _track_workspace_change(workspace_id)

    updated_ws = db.workspaces.find_one({"_id": ObjectId(workspace_id)})
    return {"success": True, "message": "Document added to workspace", "data": serialize_doc(updated_ws)}


@router.delete("/{workspace_id}/documents/{document_id}")
def remove_document_from_workspace(
    workspace_id: str,
    document_id: str,
    user_id: ObjectId = Depends(get_current_user_id),
):
    workspace = _get_owned_workspace(workspace_id, user_id)
    db = get_db()

    attached = [str(d) for d in (workspace.get("document_ids") or [])]
    attached = [d for d in attached if d != str(document_id)]
    db.workspaces.update_one(
        {"_id": ObjectId(workspace_id)},
        {"$set": {"document_ids": attached}},
    )

    if is_valid_object_id(document_id):
        db.documents.update_one(
            {
                "_id": ObjectId(document_id),
                "user_id": user_id,
            },
            {"$set": {"workspace_id": None}},
        )

    _refresh_workspace_index(workspace_id)
    _track_workspace_change(workspace_id)

    updated_ws = db.workspaces.find_one({"_id": ObjectId(workspace_id)})
    return {"success": True, "message": "Document removed from workspace", "data": serialize_doc(updated_ws)}


@router.get("/{workspace_id}/documents")
def list_workspace_documents(
    workspace_id: str,
    user_id: ObjectId = Depends(get_current_user_id),
):
    workspace = _get_owned_workspace(workspace_id, user_id)
    db = get_db()

    raw_ids = workspace.get("document_ids") or []
    doc_object_ids = [ObjectId(d) for d in raw_ids if is_valid_object_id(d)]

    or_clauses = [
        {"workspace_id": ObjectId(workspace_id)},
        {"workspace_id": str(workspace_id)},
    ]
    if doc_object_ids:
        or_clauses.append({"_id": {"$in": doc_object_ids}})

    query = {
        "user_id": user_id,
        "$or": or_clauses,
    }
    raw_docs = list(db.documents.find(query).sort("uploaded_at", -1))
    seen = set()
    docs = []
    for d in raw_docs:
        sid = str(d["_id"])
        if sid not in seen:
            seen.add(sid)
            docs.append(d)
    return {"success": True, "message": "Success", "data": serialize_list(docs)}


@router.get("/{workspace_id}/offline-index")
def get_offline_index(
    workspace_id: str,
    user_id: ObjectId = Depends(get_current_user_id),
):
    """
    Returns a lightweight index of all documents in the workspace for offline storage on mobile devices.
    Returns the document ID, filename, and a short snippet (first chunk).
    """
    _get_owned_workspace(workspace_id, user_id)
    db = get_db()
    
    docs = list(db.documents.find({"workspace_id": ObjectId(workspace_id), "user_id": user_id, "status": "ready"}))
    
    index_data = []
    for doc in docs:
        doc_id = str(doc["_id"])
        snippet = ""
        try:
            chunks = rag_service.load_document_chunks(doc_id)
            if chunks:
                first_chunk_text = chunks[0].get("text", "")
                snippet = first_chunk_text[:500].strip() + ("..." if len(first_chunk_text) > 500 else "")
        except FileNotFoundError:
            continue
            
        index_data.append({
            "document_id": doc_id,
            "filename": doc.get("original_filename", ""),
            "snippet": snippet
        })
        
    return {"success": True, "message": "Offline index generated", "data": index_data}


# ===========================================================================
# Ask & Summarize over the whole workspace
# ===========================================================================
@router.post("/{workspace_id}/ask")
async def ask_workspace(
    workspace_id: str,
    payload: WorkspaceAskRequest,
    request: Request,
    user_id: ObjectId = Depends(get_current_user_id),
):
    """
    Unified ask & summarize endpoint across all documents in a workspace.
    Supports standard JSON responses or real-time Server-Sent Events (SSE) streaming.
    Pass `"stream": true` to stream token-by-token.
    """
    if not is_valid_object_id(workspace_id):
        if payload.stream:
            return error_stream("Invalid workspace_id")
        raise HTTPException(status_code=400, detail="Invalid workspace_id")

    workspace = _get_owned_workspace(workspace_id, user_id)
    if not payload.stream:
        _ensure_ready_workspace(workspace)

    question = payload.question.strip()
    if not question:
        if payload.stream:
            return error_stream("Question cannot be empty")
        raise HTTPException(status_code=400, detail="Question cannot be empty")

    should_summarize = payload.summarize or _looks_like_summary(question)
    ws_docs = _get_workspace_documents(workspace_id)

    # ----------------- STREAMING RESPONSE (SSE) -----------------
    if payload.stream:
        # 1. Summary request
        if should_summarize:
            if not ws_docs:
                def empty_summary_stream():
                    msg = f"This workspace (**{workspace.get('name', 'Workspace')}**) does not have any documents attached yet. Please upload or attach a PDF, DOCX, or TXT file so I can summarize it!"
                    yield format_sse("delta", {"text": msg})
                    yield format_sse("sources", {"sources": []})
                    yield format_sse("done", {})
                return StreamingResponse(empty_summary_stream(), media_type="text/event-stream", headers=SSE_HEADERS)

            try:
                text, sources = await _gather_workspace_text_async(workspace_id, user_id, payload.document_ids)
            except Exception as exc:
                logger.error("Workspace summarize failed for ws=%s: %s", workspace_id, exc, exc_info=True)
                return error_stream("Workspace summarization failed. Please check document status and try again.")

            async def summary_stream():
                gen = None
                try:
                    yield format_sse("delta", {"text": ""})
                    gen = ollama_service.summarize_text_stream(text)
                    for delta in gen:
                        if request and await request.is_disconnected():
                            logger.info("Client disconnected during ws summary stream; stopping Ollama.")
                            break
                        yield format_sse("delta", {"text": delta})
                        await asyncio.sleep(0)
                    yield format_sse("sources", {"sources": sources})
                except OllamaServiceError as exc:
                    yield format_sse("error", {"detail": str(exc)})
                finally:
                    if gen is not None and hasattr(gen, "close"):
                        try:
                            gen.close()
                        except Exception as exc:
                            logger.debug("Error closing ollama stream: %s", exc)
                yield format_sse("done", {})
            return StreamingResponse(summary_stream(), media_type="text/event-stream", headers=SSE_HEADERS)

        # 2. Document listing request
        if _looks_like_document_list_request(question):
            def doc_list_stream():
                if not ws_docs:
                    msg = f"There are currently no documents stored in the **{workspace.get('name', 'Workspace')}** workspace. You can upload PDF, DOCX, or TXT files to get started."
                    doc_sources = []
                else:
                    lines = [f"The following **{len(ws_docs)} document(s)** are stored in the **{workspace.get('name', 'Workspace')}** workspace:\n"]
                    for i, d in enumerate(ws_docs, 1):
                        fn = d.get('original_filename', 'Document')
                        ft = d.get('file_type', 'txt').upper()
                        chunks = d.get('total_chunks', 0)
                        st = d.get('status', 'ready')
                        lines.append(f"{i}. **{fn}** (`{ft}`) — *{chunks} indexed chunks* ({st})")
                    lines.append("\nYou can ask me specific questions or ask for a summary of any of these documents!")
                    msg = "\n".join(lines)
                    doc_sources = [{"document_id": d["document_id"], "original_filename": d["original_filename"]} for d in ws_docs]
                yield format_sse("delta", {"text": msg})
                yield format_sse("sources", {"sources": doc_sources})
                yield format_sse("done", {})
            return StreamingResponse(doc_list_stream(), media_type="text/event-stream", headers=SSE_HEADERS)

        # 3. Greeting request
        if _looks_like_greeting(question):
            def greet_stream():
                ws_name = workspace.get("name", "Workspace")
                if not ws_docs:
                    msg = f"Hello! Welcome to the **{ws_name}** workspace. No documents are attached yet. You can attach PDF, DOCX, or TXT files to ask questions and get instant AI-grounded answers!"
                    doc_sources = []
                else:
                    first_fn = ws_docs[0].get('original_filename', 'Document')
                    msg = (
                        f"Hello! How can I help you with **{ws_name}** today?\n\n"
                        f"I have access to **{len(ws_docs)} attached document(s)** (such as *{first_fn}*). "
                        f"You can ask me specific questions about your files, ask for summaries, generate flashcards, or ask general questions!"
                    )
                    doc_sources = [{"document_id": d["document_id"], "original_filename": d["original_filename"]} for d in ws_docs]
                yield format_sse("delta", {"text": msg})
                yield format_sse("sources", {"sources": doc_sources, "confidence": {"score": 1.0, "percentage": "100%", "level": "high", "label": "Assistant Greeting"}})
                yield format_sse("done", {})
            return StreamingResponse(greet_stream(), media_type="text/event-stream", headers=SSE_HEADERS)

        # 4. Flashcard request
        if _looks_like_flashcard_request(question):
            if not ws_docs:
                def empty_fc_stream():
                    yield format_sse("delta", {"text": "Please attach at least one document to this workspace to generate study flashcards."})
                    yield format_sse("sources", {"sources": []})
                    yield format_sse("done", {})
                return StreamingResponse(empty_fc_stream(), media_type="text/event-stream", headers=SSE_HEADERS)

            try:
                text, sources = await _gather_workspace_text_async(workspace_id, user_id, payload.document_ids)
            except Exception as exc:
                logger.error("Workspace flashcard generation failed for ws=%s: %s", workspace_id, exc, exc_info=True)
                return error_stream("Flashcard generation failed. Please try again.")

            async def fc_stream():
                gen = None
                fc_prompt = (
                    "You are an expert tutor. Based ONLY on the provided document excerpts, generate 5 comprehensive study flashcards.\n"
                    "Format each flashcard cleanly as:\n\n"
                    "### Card 1: [Key Concept / Question]\n"
                    "**Definition / Answer**: [Clear, precise definition directly from text]\n"
                    "**Key Takeaway**: [Essential takeaway]\n\n"
                    "Format all 5 cards consistently without any extra commentary.\n\n"
                    f"DOCUMENT EXCERPTS:\n{text[:6000]}"
                )
                try:
                    yield format_sse("delta", {"text": "Here are 5 active-recall study flashcards generated from your workspace documents:\n\n"})
                    gen = ollama_service.chat_stream(
                        [{"role": "user", "content": fc_prompt}],
                        model=ollama_service.best_model_for_chat(),
                        options={"num_predict": 1024, "temperature": 0.2},
                    )
                    for delta in gen:
                        if request and await request.is_disconnected():
                            break
                        yield format_sse("delta", {"text": delta})
                        await asyncio.sleep(0)
                    yield format_sse("sources", {"sources": sources, "confidence": {"score": 1.0, "percentage": "100%", "level": "high", "label": "Document Grounded"}})
                except Exception as exc:
                    yield format_sse("error", {"detail": str(exc)})
                finally:
                    if gen is not None and hasattr(gen, "close"):
                        try:
                            gen.close()
                        except Exception:
                            pass
                yield format_sse("done", {})
            return StreamingResponse(fc_stream(), media_type="text/event-stream", headers=SSE_HEADERS)

        # 5. Quiz request
        if _looks_like_quiz_request(question):
            if not ws_docs:
                def empty_qz_stream():
                    yield format_sse("delta", {"text": "Please attach at least one document to this workspace to generate a practice quiz."})
                    yield format_sse("sources", {"sources": []})
                    yield format_sse("done", {})
                return StreamingResponse(empty_qz_stream(), media_type="text/event-stream", headers=SSE_HEADERS)

            try:
                text, sources = await _gather_workspace_text_async(workspace_id, user_id, payload.document_ids)
            except Exception as exc:
                logger.error("Workspace quiz generation failed for ws=%s: %s", workspace_id, exc, exc_info=True)
                return error_stream("Quiz generation failed. Please try again.")

            async def qz_stream():
                gen = None
                qz_prompt = (
                    "You are an expert academic examiner. Based ONLY on the provided document excerpts, generate a 4-question multiple-choice practice quiz.\n"
                    "Format each question cleanly as:\n\n"
                    "### Question 1: [Question text?]\n"
                    "- A) [Option A]\n"
                    "- B) [Option B]\n"
                    "- C) [Option C]\n"
                    "- D) [Option D]\n\n"
                    "**Correct Answer**: [Correct Option] — [Clear explanation based strictly on the document]\n\n"
                    "Provide all 4 questions consistently without any extra commentary.\n\n"
                    f"DOCUMENT EXCERPTS:\n{text[:6000]}"
                )
                try:
                    yield format_sse("delta", {"text": "Here is a 4-question test prep practice quiz generated from your workspace documents:\n\n"})
                    gen = ollama_service.chat_stream(
                        [{"role": "user", "content": qz_prompt}],
                        model=ollama_service.best_model_for_chat(),
                        options={"num_predict": 1024, "temperature": 0.2},
                    )
                    for delta in gen:
                        if request and await request.is_disconnected():
                            break
                        yield format_sse("delta", {"text": delta})
                        await asyncio.sleep(0)
                    yield format_sse("sources", {"sources": sources, "confidence": {"score": 1.0, "percentage": "100%", "level": "high", "label": "Document Grounded"}})
                except Exception as exc:
                    yield format_sse("error", {"detail": str(exc)})
                finally:
                    if gen is not None and hasattr(gen, "close"):
                        try:
                            gen.close()
                        except Exception:
                            pass
                yield format_sse("done", {})
            return StreamingResponse(qz_stream(), media_type="text/event-stream", headers=SSE_HEADERS)

# 7. Study guide request
        if _looks_like_study_guide_request(question):
            if not ws_docs:
                def empty_sg_stream():
                    yield format_sse("delta", {"text": "Please attach at least one document to this workspace to generate a study guide."})
                    yield format_sse("sources", {"sources": []})
                    yield format_sse("done", {})
                return StreamingResponse(empty_sg_stream(), media_type="text/event-stream", headers=SSE_HEADERS)

            try:
                text, sources = await _gather_workspace_text_async(workspace_id, user_id, payload.document_ids)
            except Exception as exc:
                logger.error("Workspace study guide generation failed for ws=%s: %s", workspace_id, exc, exc_info=True)
                return error_stream("Study guide generation failed. Please try again.")

            async def sg_stream():
                gen = None
                sg_prompt = (
                    "Based on the following workspace document content, create a comprehensive, structured study guide.\n"
                    "Include the following sections:\n"
                    "- ## 1. Executive Summary & Core Themes\n"
                    "- ## 2. Key Definitions & Terminology\n"
                    "- ## 3. Core Mechanisms & Principles\n"
                    "- ## 4. High-Yield Exam Takeaways\n\n"
                    "Use clean markdown formatting with bold headers and bullet points.\n\n"
                    f"DOCUMENT EXCERPTS:\n{text[:6000]}"
                )
                try:
                    yield format_sse("delta", {"text": "Here is a comprehensive study guide generated from your workspace documents:\n\n"})
                    gen = ollama_service.chat_stream(
                        [{"role": "user", "content": sg_prompt}],
                        model=ollama_service.best_model_for_chat(),
                        options={"num_predict": 1200, "temperature": 0.2},
                    )
                    for delta in gen:
                        if request and await request.is_disconnected():
                            break
                        yield format_sse("delta", {"text": delta})
                        await asyncio.sleep(0)
                    yield format_sse("sources", {"sources": sources, "confidence": {"score": 1.0, "percentage": "100%", "level": "high", "label": "Document Grounded"}})
                except Exception as exc:
                    yield format_sse("error", {"detail": str(exc)})
                finally:
                    if gen is not None and hasattr(gen, "close"):
                        try:
                            gen.close()
                        except Exception:
                            pass
                yield format_sse("done", {})
            return StreamingResponse(sg_stream(), media_type="text/event-stream", headers=SSE_HEADERS)

        # 4. Empty workspace check for regular questions
        if not ws_docs:
            def empty_ws_stream():
                msg = f"This workspace (**{workspace.get('name', 'Workspace')}**) does not have any documents attached yet. Please upload or attach a PDF, DOCX, or TXT file so I can analyze it and answer your questions!"
                yield format_sse("delta", {"text": msg})
                yield format_sse("sources", {"sources": []})
                yield format_sse("done", {})
            return StreamingResponse(empty_ws_stream(), media_type="text/event-stream", headers=SSE_HEADERS)

        try:
            relevant = rag_service.search_workspace(
                workspace_id,
                question,
                top_k=settings.RAG_TOP_K,
                document_ids=payload.document_ids,
            )
        except FileNotFoundError:
            _refresh_workspace_index(workspace_id)
            try:
                relevant = rag_service.search_workspace(
                    workspace_id,
                    question,
                    top_k=settings.RAG_TOP_K,
                    document_ids=payload.document_ids,
                )
            except Exception as exc:
                logger.error("Workspace search failed after refresh for ws=%s: %s", workspace_id, exc, exc_info=True)
                return error_stream("Workspace search is temporarily unavailable. Please try again.")
        except Exception as exc:
            logger.error("Workspace search failed for ws=%s: %s", workspace_id, exc, exc_info=True)
            return error_stream("Workspace search is temporarily unavailable. Please try again.")

        if not relevant and ws_docs and not payload.document_ids:
            _refresh_workspace_index(workspace_id)
            try:
                relevant = rag_service.search_workspace(
                    workspace_id,
                    question,
                    top_k=settings.RAG_TOP_K,
                    document_ids=payload.document_ids,
                )
            except Exception:
                pass

        if relevant:
            allowed_ids = {str(d["document_id"]) for d in ws_docs}
            if payload.document_ids:
                allowed_ids = allowed_ids.intersection({str(d) for d in payload.document_ids})
            relevant = validate_retrieved_chunks(relevant, allowed_ids, settings.RAG_MIN_SCORE)

        context, sources = _build_context(relevant)
        confidence = _calculate_confidence(relevant)
        if not context.strip():
            def no_context_stream():
                msg = "The answer to this question was not found in the uploaded workspace documents."
                yield format_sse("delta", {"text": msg})
                yield format_sse("sources", {"sources": [], "confidence": {"score": 0.0, "percentage": "0%", "level": "low", "label": "Not Found in Documents"}})
                yield format_sse("done", {})
            return StreamingResponse(no_context_stream(), media_type="text/event-stream", headers=SSE_HEADERS)

        async def event_stream():
            full = ""
            active_sources = list(sources) if sources else []
            gen = None
            try:
                gen = ollama_service.answer_from_context_stream(question, context, sources=active_sources)
                for delta in gen:
                    if request and await request.is_disconnected():
                        logger.info("Client disconnected during workspace ask stream; stopping Ollama.")
                        break
                    full += delta
                    yield format_sse("delta", {"text": delta})
                    await asyncio.sleep(0)
                if _answer_not_found(full):
                    active_sources = []
                    yield format_sse("sources", {"sources": [], "confidence": {"score": 0.0, "percentage": "0%", "level": "low", "label": "Not Found in Documents"}})
                else:
                    yield format_sse("sources", {"sources": active_sources, "confidence": confidence, "grounding_confidence": get_grounding_confidence(relevant)})
                done_reason = getattr(ollama_service, "last_done_reason", "stop")
                yield format_sse("done", {"done_reason": done_reason})
            except OllamaServiceError as exc:
                logger.error("OllamaServiceError during stream for ws=%s: %s", workspace_id, exc)
                yield format_sse("error", {"detail": str(exc)})
            except Exception as exc:
                logger.error("Unexpected error during stream for ws=%s: %s", workspace_id, exc, exc_info=True)
                yield format_sse("error", {"detail": f"Stream error: {exc}"})
            finally:
                if gen is not None and hasattr(gen, "close"):
                    try:
                        gen.close()
                    except Exception as exc:
                        logger.debug("Error closing ollama stream: %s", exc)

        return StreamingResponse(event_stream(), media_type="text/event-stream", headers=SSE_HEADERS)

   
    if should_summarize:
        return _summarize_workspace(workspace_id, user_id, payload.document_ids)

    if _looks_like_document_list_request(question):
        if not ws_docs:
            ans = f"There are currently no documents stored in the **{workspace.get('name', 'Workspace')}** workspace."
            doc_sources = []
        else:
            lines = [f"The following **{len(ws_docs)} document(s)** are stored in **{workspace.get('name', 'Workspace')}**:\n"]
            for i, d in enumerate(ws_docs, 1):
                fn = d.get('original_filename', 'Document')
                ft = d.get('file_type', 'txt').upper()
                chunks = d.get('total_chunks', 0)
                st = d.get('status', 'ready')
                lines.append(f"{i}. **{fn}** (`{ft}`) — *{chunks} indexed chunks* ({st})")
            lines.append("\nYou can ask me specific questions or ask for a summary of any of these documents!")
            ans = "\n".join(lines)
            doc_sources = [{"document_id": d["document_id"], "original_filename": d["original_filename"]} for d in ws_docs]
        return {
            "success": True,
            "message": "Success",
            "data": {"answer": ans, "sources": doc_sources, "confidence": {"score": 1.0, "percentage": "100%", "level": "high", "label": "Document Index"}, "summarized": False},
        }

    if _looks_like_greeting(question):
        ws_name = workspace.get("name", "Workspace")
        if not ws_docs:
            msg = f"Hello! Welcome to the **{ws_name}** workspace. No documents are attached yet. You can attach PDF, DOCX, or TXT files to ask questions and get instant AI-grounded answers!"
            doc_sources = []
        else:
            first_fn = ws_docs[0].get('original_filename', 'Document')
            msg = (
                f"Hello! How can I help you with **{ws_name}** today?\n\n"
                f"I have access to **{len(ws_docs)} attached document(s)** (such as *{first_fn}*). "
                f"You can ask me specific questions about your files, ask for summaries, generate flashcards, or ask general questions!"
            )
            doc_sources = [{"document_id": d["document_id"], "original_filename": d["original_filename"]} for d in ws_docs]
        return {
            "success": True,
            "message": "Success",
            "data": {"answer": msg, "sources": doc_sources, "confidence": {"score": 1.0, "percentage": "100%", "level": "high", "label": "Assistant Greeting"}, "summarized": False},
        }

    if _looks_like_flashcard_request(question):
        return generate_workspace_flashcards(workspace_id, None, user_id)

    if _looks_like_quiz_request(question):
        return generate_workspace_quiz(workspace_id, None, user_id)
    if _looks_like_study_guide_request(question):
        return generate_workspace_study_guide(workspace_id, None, user_id)

    if not ws_docs:
        return {
            "success": True,
            "message": "No documents attached",
            "data": {
                "answer": f"This workspace (**{workspace.get('name', 'Workspace')}**) does not have any documents attached yet. Please upload or attach a PDF, DOCX, or TXT file so I can analyze it and answer your questions!",
                "sources": [],
                "confidence": {"score": 0.0, "percentage": "0%", "level": "low", "label": "No Documents"},
                "summarized": False,
            },
        }

    try:
        relevant = rag_service.search_workspace(
            workspace_id,
            question,
            document_ids=payload.document_ids,
        )
    except FileNotFoundError:
        _refresh_workspace_index(workspace_id)
        try:
            relevant = rag_service.search_workspace(
                workspace_id,
                question,
                document_ids=payload.document_ids,
            )
        except Exception as exc:
            logger.error("Workspace search failed after refresh for ws=%s: %s", workspace_id, exc, exc_info=True)
            raise HTTPException(status_code=500, detail=f"Workspace search failed: {exc}")
    except Exception as exc:
        logger.error("Workspace search failed for ws=%s: %s", workspace_id, exc, exc_info=True)
        raise HTTPException(status_code=500, detail=f"Workspace search failed: {exc}")

    if not relevant and ws_docs and not payload.document_ids:
        _refresh_workspace_index(workspace_id)
        try:
            relevant = rag_service.search_workspace(
                workspace_id,
                question,
                document_ids=payload.document_ids,
            )
        except Exception:
            pass

    if relevant:
        allowed_ids = {str(d["document_id"]) for d in ws_docs}
        if payload.document_ids:
            allowed_ids = allowed_ids.intersection({str(d) for d in payload.document_ids})
        relevant = validate_retrieved_chunks(relevant, allowed_ids, settings.RAG_MIN_SCORE)

    if not relevant:
        # STRICT WORKSPACE-ONLY MODE: an empty or irrelevant retrieval result must
        # never produce a general-knowledge answer. This endpoint is scoped to a
        # specific workspace, so the LLM's parametric knowledge is not admissible
        # evidence. Always abstain with empty sources and zero confidence.
        logger.info(
            "Workspace abstention: no chunks passed the relevance floor (ws=%s, docs=%d, question_len=%d)",
            workspace_id, len(ws_docs), len(question or ""),
        )
        return {
            "success": True,
            "message": "No direct answer found in workspace documents",
            "data": {
                "answer": NO_CONTEXT_RESPONSE,
                "sources": [],
                "confidence": {"score": 0.0, "percentage": "0%", "level": "low", "label": "Not Found in Documents"},
                "summarized": False,
            },
        }

    context, sources = _build_context(relevant)
    confidence = _calculate_confidence(relevant)

    # Chunks can be non-empty yet carry only whitespace text. Guard here so the
    # LLM is never invoked with empty evidence in workspace-only mode.
    if not (context or "").strip():
        logger.info(
            "Workspace abstention: retrieved chunks had no usable text (ws=%s, docs=%d)",
            workspace_id, len(ws_docs),
        )
        return {
            "success": True,
            "message": "No direct answer found in workspace documents",
            "data": {
                "answer": NO_CONTEXT_RESPONSE,
                "sources": [],
                "confidence": {"score": 0.0, "percentage": "0%", "level": "low", "label": "Not Found in Documents"},
                "summarized": False,
            },
        }

    try:
        answer = ollama_service.answer_from_context(question, context, sources=sources)
    except OllamaServiceError as exc:
        raise HTTPException(status_code=503, detail=str(exc))

    if getattr(settings, "RAG_CITATION_VALIDATION_ENABLED", True) and sources:
        answer = validate_and_sanitize_citations(answer, len(sources))

    if _answer_not_found(answer):
        return {
            "success": True,
            "message": "No direct answer found in workspace documents",
            "data": {
                "answer": "The answer to this question was not found in the uploaded workspace documents.",
                "sources": [],
                "confidence": {"score": 0.0, "percentage": "0%", "level": "low", "label": "Not Found in Documents"},
                "summarized": False,
            },
        }

    return {
        "success": True,
        "message": "Success",
        "data": {
            "answer": answer,
            "response": answer,
            "sources": sources,
            "confidence": confidence,
            "grounding_confidence": get_grounding_confidence(relevant),
            "summarized": False,
        },
    }



@router.post("/{workspace_id}/summarize")
async def summarize_workspace_route(
    workspace_id: str,
    request: Request,
    payload: WorkspaceSummarizeRequest = WorkspaceSummarizeRequest(),
    user_id: ObjectId = Depends(get_current_user_id),
):
    """
    Unified summarize endpoint for a workspace.
    Supports standard JSON responses or real-time Server-Sent Events (SSE) streaming.
    Pass `"stream": true` to stream token-by-token.
    """
    if not is_valid_object_id(workspace_id):
        if payload.stream:
            return error_stream("Invalid workspace_id")
        raise HTTPException(status_code=400, detail="Invalid workspace_id")

    _get_owned_workspace(workspace_id, user_id)

    if payload.stream:
        try:
            text, sources = await _gather_workspace_text_async(workspace_id, user_id, payload.document_ids)
        except HTTPException as exc:
            return error_stream(str(exc.detail))

        async def event_stream():
            gen = None
            try:
                yield format_sse("delta", {"text": ""})
                gen = ollama_service.summarize_text_stream(text)
                for delta in gen:
                    if request and await request.is_disconnected():
                        logger.info("Client disconnected during ws summarize stream; stopping Ollama.")
                        break
                    yield format_sse("delta", {"text": delta})
                    await asyncio.sleep(0)
                yield format_sse("sources", {"sources": sources})
            except OllamaServiceError as exc:
                yield format_sse("error", {"detail": str(exc)})
            finally:
                if gen is not None and hasattr(gen, "close"):
                    try:
                        gen.close()
                    except Exception as exc:
                        logger.debug("Error closing ollama stream: %s", exc)
            yield format_sse("done", {})

        return StreamingResponse(event_stream(), media_type="text/event-stream", headers=SSE_HEADERS)

    summary, sources = _build_workspace_summary(workspace_id, user_id, payload.document_ids)
    return {
        "success": True,
        "message": "Success",
        "data": {
            "summary": summary,
            "answer": summary,
            "sources": sources,
            "summarized": True,
        },
    }




# ===========================================================================
# Internal helpers (summary + request detection)
# ===========================================================================

def _answer_not_found(answer: str) -> bool:
    from core.reliability import is_not_found_answer as _shared_not_found
    return _shared_not_found(answer)


async def _gather_workspace_text_async(
    workspace_id: str,
    user_id: ObjectId,
    document_ids: Optional[List[str]] = None,
    max_chars: int = 12000,
) -> Tuple[str, List[dict]]:
    doc_meta = _get_workspace_documents(workspace_id)
    if not doc_meta:
        db = get_db()
        for _ in range(10):
            processing_doc = db.documents.find_one({
                "$or": [{"workspace_id": ObjectId(workspace_id)}, {"workspace_id": str(workspace_id)}],
                "status": "processing"
            })
            if not processing_doc:
                break
            await asyncio.sleep(0.5)
            doc_meta = _get_workspace_documents(workspace_id)
            if doc_meta:
                break

    if not doc_meta:
        raise HTTPException(status_code=404, detail="No ready documents in this workspace")

    if document_ids:
        allowed = {str(d) for d in document_ids}
        doc_meta = [d for d in doc_meta if d["document_id"] in allowed]
        if not doc_meta:
            raise HTTPException(status_code=404, detail="No matching documents found")

    parts: List[str] = []
    sources: List[dict] = []
    per_doc_limit = max(1000, max_chars // max(1, len(doc_meta)))

    for meta in doc_meta:
        try:
            chunks = rag_service.load_document_chunks(meta["document_id"])
        except FileNotFoundError:
            continue
        text = "\n\n".join(c.get("text", "") for c in chunks)
        if not text.strip():
            continue
        sampled = _sample_study_text(text, max_chars=per_doc_limit)
        fn = meta.get("original_filename") or meta.get("filename", "Document")
        parts.append(f"=== Document: {fn} ===\n{sampled}")
        sources.append({"document_id": meta["document_id"], "original_filename": fn})

    if not parts:
        raise HTTPException(status_code=404, detail="No text content in workspace documents")

    return "\n\n".join(parts), sources


def _gather_workspace_text(
    workspace_id: str,
    user_id: ObjectId,
    document_ids: Optional[List[str]] = None,
    max_chars: int = 4000,
) -> Tuple[str, List[dict]]:
    doc_meta = _get_workspace_documents(workspace_id)
    if not doc_meta:
        # Check if documents exist in workspace but are still being processed in background
        import time
        db = get_db()
        for _ in range(10):
            processing_doc = db.documents.find_one({
                "$or": [{"workspace_id": ObjectId(workspace_id)}, {"workspace_id": str(workspace_id)}],
                "status": "processing"
            })
            if not processing_doc:
                break
            time.sleep(0.5)
            doc_meta = _get_workspace_documents(workspace_id)
            if doc_meta:
                break

    if not doc_meta:
        raise HTTPException(status_code=404, detail="No ready documents in this workspace")

    if document_ids:
        allowed = {str(d) for d in document_ids}
        doc_meta = [d for d in doc_meta if d["document_id"] in allowed]
        if not doc_meta:
            raise HTTPException(status_code=404, detail="No matching documents found")

    parts: List[str] = []
    sources: List[dict] = []
    per_doc_limit = max(1000, max_chars // max(1, len(doc_meta)))

    for meta in doc_meta:
        try:
            chunks = rag_service.load_document_chunks(meta["document_id"])
        except FileNotFoundError:
            continue
        text = "\n\n".join(c.get("text", "") for c in chunks)
        if not text.strip():
            continue
        sampled = _sample_study_text(text, max_chars=per_doc_limit)
        parts.append(f"[Document: {meta['original_filename']}]\n{sampled}")
        sources.append({"document_id": meta["document_id"], "original_filename": meta["original_filename"]})

    if not parts:
        raise HTTPException(status_code=404, detail="No readable content found in the workspace")
    combined = "\n\n".join(parts)
    if len(combined) > max_chars:
        combined = _sample_study_text(combined, max_chars=max_chars)
    return combined, sources


def _build_workspace_summary(
    workspace_id: str,
    user_id: ObjectId,
    document_ids: Optional[List[str]] = None,
) -> Tuple[str, List[dict]]:
    text, sources = _gather_workspace_text(workspace_id, user_id, document_ids)
    try:
        summary = ollama_service.summarize_text(text)
        return summary, sources
    except OllamaServiceError as exc:
        raise HTTPException(status_code=503, detail=str(exc))


def _summarize_workspace(
    workspace_id: str,
    user_id: ObjectId,
    document_ids: Optional[List[str]] = None,
):
    text, sources = _gather_workspace_text(workspace_id, user_id, document_ids)
    try:
        summary = ollama_service.summarize_text(text)
    except OllamaServiceError as exc:
        raise HTTPException(status_code=503, detail=str(exc))
    return {
        "success": True,
        "message": "Success",
        "data": {"answer": summary, "summary": summary, "sources": sources, "summarized": True},
    }


def _extract_json_array(raw_text: str, root_key: str) -> List[dict]:
    return extract_study_json(raw_text, root_key)
@router.post("/{workspace_id}/flashcards")
def generate_workspace_flashcards(
    workspace_id: str,
    payload: Optional[WorkspaceStudyRequest] = None,
    user_id: ObjectId = Depends(get_current_user_id),
):
    """
    Generate interactive Q&A study flashcards (Front/Back) from workspace documents.
    Topic-aware: If topic is provided, retrieves the most relevant chunks instead of generic sampling.
    """
    ws = _get_owned_workspace(workspace_id, user_id)
    count = payload.get_count() if payload else 5
    doc_ids = payload.document_ids if payload else None
    raw_topic = (payload.topic or "").strip() if payload else ""
    topic = clean_study_topic(raw_topic, ws.get("name", ""))

    text = ""
    sources = []

    # If user provided a specific topic, retrieve targeted context via RAG
    if topic:
        try:
            matched = rag_service.search_workspace(
                workspace_id,
                topic,
                top_k=8,
                min_score=0.25,
                document_ids=doc_ids,
            )
            if matched:
                text, sources = _build_context(matched, max_chars=4000)
        except Exception as exc:
            logger.warning("RAG retrieval for workspace flashcard topic '%s' failed: %s", topic, exc)

    if not text.strip():
        try:
            text, sources = _gather_workspace_text(workspace_id, user_id, doc_ids)
        except HTTPException:
            text, sources = "", []

    if not text.strip():
        return {
            "success": True,
            "message": "No document content available to generate flashcards",
            "data": {
                "workspace_id": workspace_id,
                "flashcards": [],
                "sources": [],
            },
        }

    topic_hint = f" focused on the subject of '{topic}'" if topic else ""
    prompt = f"""You are an expert tutor. Based ONLY on the provided text, create exactly {count} study flashcards{topic_hint}.
Each flashcard must test an essential definition, key mechanism, core concept, or important fact directly mentioned in the text.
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
{_sample_study_text(text, max_chars=3500)}
"""

    try:
        raw_response = ollama_service.chat(
            [{"role": "user", "content": prompt}],
            format="json",
            options={"num_predict": 1024, "temperature": 0.15, "repeat_penalty": 1.15}
        )
        cards = extract_study_json(raw_response, "flashcards")
        formatted_cards = format_and_deduplicate_flashcards(
            raw_cards=cards,
            target_count=count,
            source_text=text,
            fallback_title=ws.get("name") or "Workspace",
        )

        return {
            "success": True,
            "message": "Flashcards generated successfully",
            "data": {
                "workspace_id": workspace_id,
                "count": len(formatted_cards),
                "flashcards": formatted_cards,
                "sources": sources,
            },
        }
    except OllamaServiceError as exc:
        logger.warning("Ollama workspace flashcard generation failed: %s; falling back to heuristic cards", exc)
        formatted_cards = format_and_deduplicate_flashcards(
            raw_cards=[],
            target_count=count,
            source_text=text,
            fallback_title=ws.get("name") or "Workspace",
        )
        if formatted_cards:
            return {
                "success": True,
                "message": "Flashcards generated successfully (heuristic fallback)",
                "data": {
                    "workspace_id": workspace_id,
                    "count": len(formatted_cards),
                    "flashcards": formatted_cards,
                    "sources": sources,
                },
            }
        raise HTTPException(status_code=503, detail=str(exc))


@router.post("/{workspace_id}/quiz")
def generate_workspace_quiz(
    workspace_id: str,
    payload: Optional[WorkspaceStudyRequest] = None,
    user_id: ObjectId = Depends(get_current_user_id),
):
    """
    Generate interactive 4-option multiple-choice quiz questions from workspace documents.
    Topic-aware: If topic is provided, retrieves the most relevant chunks via RAG.
    """
    _get_owned_workspace(workspace_id, user_id)
    count = payload.get_count() if payload else 5
    doc_ids = payload.document_ids if payload else None
    ws = _get_owned_workspace(workspace_id, user_id)
    topic = (payload.topic or "").strip() if payload else ""
    topic = clean_study_topic(topic, ws.get("name", ""))

    text = ""
    sources = []

    if topic:
        try:
            matched = rag_service.search_workspace(
                workspace_id,
                topic,
                top_k=8,
                min_score=0.25,
                document_ids=doc_ids,
            )
            if matched:
                text, sources = _build_context(matched, max_chars=4000)
        except Exception:
            pass

    if not text.strip():
        try:
            text, sources = _gather_workspace_text(workspace_id, user_id, doc_ids)
        except HTTPException:
            text, sources = "", []

    if not text.strip():
        return {
            "success": True,
            "message": "No document content available to generate quiz",
            "data": {
                "workspace_id": workspace_id,
                "quiz": [],
                "sources": [],
            },
        }

    topic_hint = f" focused on '{topic}'" if topic else ""
    prompt = f"""You are an educational assessment creator. Based ONLY on the provided text, create exactly {count} multiple-choice questions{topic_hint}.
Cover different parts of the text. Each question tests one clear fact. Never invent facts outside the text.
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
{_sample_study_text(text, max_chars=3500)}
"""

    try:
        raw_response = ollama_service.chat(
            [{"role": "user", "content": prompt}],
            format="json",
            options={"num_predict": 1024, "temperature": 0.2}
        )
        questions = _extract_json_array(raw_response, "quiz")
        # Never invent a question when the model output cannot be parsed: a
        # fabricated multiple-choice item with fabricated options and a
        # fabricated "correct" index would be indistinguishable from a real one.
        if not questions:
            logger.warning("Quiz generation failed to parse model output for ws=%s", workspace_id)
            return {
                "success": False,
                "message": "Quiz could not be generated from the workspace documents. Please try again.",
                "data": {
                    "workspace_id": workspace_id,
                    "count": 0,
                    "quiz": [],
                    "sources": sources,
                    "parse_failed": True,
                },
            }

        formatted_quiz = []
        for i, q in enumerate(questions[:count], 1):
            opts = q.get("options", [])
            if not isinstance(opts, list) or len(opts) < 2:
                # Drop malformed items rather than padding with invented choices.
                continue
            opts = [str(o) for o in opts[:4]]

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
                "options": opts,
                "correct_answer_index": idx,
                "explanation": str(q.get("explanation", "Derived from the uploaded document context.")),
            })

        return {
            "success": True,
            "message": "Quiz generated successfully",
            "data": {
                "workspace_id": workspace_id,
                "count": len(formatted_quiz),
                "quiz": formatted_quiz,
                "sources": sources,
            },
        }
    except OllamaServiceError as exc:
        raise HTTPException(status_code=503, detail=str(exc))


@router.post("/{workspace_id}/study-guide")
def generate_workspace_study_guide(
    workspace_id: str,
    payload: Optional[WorkspaceStudyRequest] = None,
    user_id: ObjectId = Depends(get_current_user_id),
):
    """
    Generate a complete, unified study package (Flashcards + Quiz + Summary).
    """
    _get_owned_workspace(workspace_id, user_id)
    try:
        fc_res = generate_workspace_flashcards(workspace_id, payload, user_id)
    except Exception as exc:
        logger.warning("Flashcard generation in study-guide failed: %s", exc)
        fc_res = {"data": {"flashcards": [], "sources": []}}

    try:
        qz_res = generate_workspace_quiz(workspace_id, payload, user_id)
    except Exception as exc:
        logger.warning("Quiz generation in study-guide failed: %s", exc)
        qz_res = {"data": {"quiz": []}}

    return {
        "success": True,
        "message": "Study guide generated successfully",
        "data": {
            "workspace_id": workspace_id,
            "flashcards": fc_res.get("data", {}).get("flashcards", []),
            "quiz": qz_res.get("data", {}).get("quiz", []),
            "sources": fc_res.get("data", {}).get("sources", []),
        },
    }