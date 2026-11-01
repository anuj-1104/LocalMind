from typing import Optional
from pydantic import BaseModel, Field


class DocumentAskRequest(BaseModel):
    question: str = Field(..., min_length=1)
    # When True (or the question asks to "summarize") a document-specific
    # summary is generated instead of a lookup answer.
    summarize: Optional[bool] = False
    # When True, response is streamed token-by-token using Server-Sent Events (SSE).
    stream: bool = Field(default=False, description="Whether to stream response as SSE")
