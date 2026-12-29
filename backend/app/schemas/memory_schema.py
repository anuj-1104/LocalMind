from typing import Optional
from pydantic import BaseModel, Field


class MemoryCreateRequest(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    key: Optional[str] = None
    value: Optional[str] = None
    category: str = Field(default="general", max_length=50)

    def resolve_title(self) -> str:
        return (self.title or self.key or "Untitled Memory").strip()

    def resolve_content(self) -> str:
        return (self.content or self.value or "").strip()


class MemoryUpdateRequest(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    category: Optional[str] = None


class MemorySearchRequest(BaseModel):
    query: str = Field(..., min_length=1)
