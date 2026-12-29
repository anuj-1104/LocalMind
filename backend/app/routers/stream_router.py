import asyncio
import logging
from typing import List, Optional
from fastapi import APIRouter, Depends, Request
from bson import ObjectId
from pydantic import BaseModel, Field

from dependencies import get_current_user_id
from core.sse import format_sse, error_stream, SSE_HEADERS
from schemas.chat_schema import ChatMessageRequest
from schemas.document_schema import DocumentAskRequest
from schemas.workspace_schema import WorkspaceAskRequest
from routers.chat_router import chat_endpoint
from routers.document_router import ask_document
from routers.workspace_router import ask_workspace
from database import get_db
from utils.object_id import is_valid_object_id
from services.rag_service import load_document_chunks
from services.ollama_service import ollama_service, OllamaServiceError
from fastapi.responses import StreamingResponse

logger = logging.getLogger("localmind")

router = APIRouter(
    prefix="/api/stream",
    tags=["Streaming (Legacy - Use core endpoints with stream=true)"],
    deprecated=True,
)

"""
DEPRECATION NOTICE:
Separate /api/stream/* endpoints are deprecated in favor of unified REST endpoints:
  - Use `POST /api/chat` with `{"stream": true, ...}`
  - Use `POST /api/documents/{id}/ask` with `{"stream": true, ...}`
  - Use `POST /api/workspaces/{id}/ask` with `{"stream": true, ...}`
  - Use `POST /api/workspaces/{id}/summarize` with `{"stream": true, ...}`

These legacy routes are maintained as thin forwarding adapters for backward compatibility
with older mobile client releases.
"""


class StreamQuestionRequest(BaseModel):
    question: str = Field(..., description="Question to ask", json_schema_extra={"example": "What is discussed in this document?"})
    document_ids: Optional[List[str]] = Field(default=None, description="Optional document IDs to filter by")
    summarize: bool = Field(default=False, description="Whether to summarize")


class StreamSummarizeRequest(BaseModel):
    document_ids: List[str] = Field(default_factory=list, description="Document IDs to summarize")


@router.post("/chat")
async def stream_chat(
    payload: ChatMessageRequest,
    request: Request,
    user_id: ObjectId = Depends(get_current_user_id),
):
    """Legacy route: forwards to POST /api/chat with stream=True."""
    logger.info("Legacy /api/stream/chat called; delegating to unified /api/chat with stream=True")
    payload.stream = True
    return await chat_endpoint(request=request, payload=payload, user_id=user_id)


@router.post("/documents/{document_id}")
async def stream_document(
    document_id: str,
    payload: StreamQuestionRequest,
    request: Request,
    user_id: ObjectId = Depends(get_current_user_id),
):
    """Legacy route: forwards to POST /api/documents/{id}/ask with stream=True."""
    logger.info("Legacy /api/stream/documents/%s called; delegating to unified /api/documents/{id}/ask with stream=True", document_id)
    doc_payload = DocumentAskRequest(
        question=payload.question,
        summarize=payload.summarize,
        stream=True,
    )
    return await ask_document(document_id=document_id, payload=doc_payload, request=request, user_id=user_id)


@router.post("/workspaces/{workspace_id}")
async def stream_workspace(
    workspace_id: str,
    payload: StreamQuestionRequest,
    request: Request,
    user_id: ObjectId = Depends(get_current_user_id),
):
    """Legacy route: forwards to POST /api/workspaces/{id}/ask with stream=True."""
    logger.info("Legacy /api/stream/workspaces/%s called; delegating to unified /api/workspaces/{id}/ask with stream=True", workspace_id)
    ws_payload = WorkspaceAskRequest(
        question=payload.question,
        document_ids=payload.document_ids,
        summarize=payload.summarize,
        stream=True,
    )
    return await ask_workspace(workspace_id=workspace_id, payload=ws_payload, request=request, user_id=user_id)


@router.post("/summarize")
def stream_summarize(
    payload: StreamSummarizeRequest,
    request: Request,
    user_id: ObjectId = Depends(get_current_user_id),
):
    """Legacy multi-document summarize stream."""
    logger.info("Legacy /api/stream/summarize called")
    db = get_db()
    doc_ids = payload.document_ids or []
    sources: List[dict] = []
    for did in doc_ids:
        if not is_valid_object_id(did):
            return error_stream(f"Invalid document_id: {did}")
        doc = db.documents.find_one({"_id": ObjectId(did), "user_id": user_id})
        if not doc:
            return error_stream("Document not found")
        sources.append({"document_id": did, "original_filename": doc.get("original_filename", "")})

    all_chunks = []
    for did in doc_ids:
        try:
            all_chunks.extend(load_document_chunks(did))
        except FileNotFoundError:
            continue
    if not all_chunks:
        return error_stream("No indexed content found for these documents")

    context_parts = []
    for c in all_chunks:
        text = (c.get("text") or "").strip()
        if text:
            context_parts.append(text)
    context = "\n\n---\n\n".join(context_parts)[:10000]

    async def event_stream():
        gen = None
        try:
            gen = ollama_service.summarize_text_stream(context)
            for delta in gen:
                if request and await request.is_disconnected():
                    logger.info("Client disconnected during summarize stream; stopping Ollama.")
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
