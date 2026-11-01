from typing import Optional, List
from pydantic import BaseModel, Field, model_validator


class WorkspaceCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    description: str = Field(default="", max_length=2000)


class WorkspaceUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    description: Optional[str] = Field(default=None, max_length=2000)


class WorkspaceAskRequest(BaseModel):
    question: str = Field(..., min_length=1)
    document_ids: Optional[List[str]] = None
    selected_document_ids: Optional[List[str]] = None
    # Force a summary instead of a Q&A lookup (e.g. "summarize").
    summarize: bool = False
    # When True, response is streamed token-by-token using Server-Sent Events (SSE).
    stream: bool = Field(default=False, description="Whether to stream response as SSE")

    @model_validator(mode="before")
    @classmethod
    def normalize_doc_ids(cls, data):
        if isinstance(data, dict):
            docs = data.get("document_ids") or data.get("selected_document_ids") or data.get("selectedDocIds")
            if docs is not None:
                data["document_ids"] = docs
        return data


class WorkspaceSummarizeRequest(BaseModel):
    document_ids: Optional[List[str]] = None
    selected_document_ids: Optional[List[str]] = None
    # When True, response is streamed token-by-token using Server-Sent Events (SSE).
    stream: bool = Field(default=False, description="Whether to stream response as SSE")

    @model_validator(mode="before")
    @classmethod
    def normalize_doc_ids(cls, data):
        if isinstance(data, dict):
            docs = data.get("document_ids") or data.get("selected_document_ids") or data.get("selectedDocIds")
            if docs is not None:
                data["document_ids"] = docs
        return data


class WorkspaceStudyRequest(BaseModel):
    document_ids: Optional[List[str]] = None
    selected_document_ids: Optional[List[str]] = None
    topic: Optional[str] = Field(default=None, description="Optional focus topic for targeted flashcards or quiz")
    count: int = Field(default=5, ge=1, le=15, description="Number of items to generate")
    num_cards: Optional[int] = None
    num_questions: Optional[int] = None
    difficulty: Optional[str] = Field(default="all", description="easy, medium, hard, or all")
    depth: Optional[str] = Field(default=None, description="concise, standard, or detailed")

    @model_validator(mode="before")
    @classmethod
    def normalize_doc_ids(cls, data):
        if isinstance(data, dict):
            docs = data.get("document_ids") or data.get("selected_document_ids") or data.get("selectedDocIds")
            if docs is not None:
                data["document_ids"] = docs
        return data

    def get_count(self) -> int:
        if self.num_questions is not None and self.num_questions > 0:
            return min(self.num_questions, 15)
        if self.num_cards is not None and self.num_cards > 0:
            return min(self.num_cards, 15)
        if self.depth == "concise":
            return 2
        return min(max(self.count, 1), 15)