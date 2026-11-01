from typing import Optional
from pydantic import BaseModel, Field


class ChatMessageRequest(BaseModel):
    message: str = Field(..., min_length=1)
    session_id: Optional[str] = None
    # When set, the answer is generated using RAG over the workspace's documents.
    workspace_id: Optional[str] = None
    # When True, response is streamed token-by-token using Server-Sent Events (SSE).
    stream: bool = Field(default=False, description="Whether to stream response as SSE")
    # Deprecated: Web search is disabled in sovereign air-gapped mode.
    web_search: bool = Field(default=False, description="Disabled in 100% sovereign air-gapped mode")

