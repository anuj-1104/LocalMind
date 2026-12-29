from pydantic import BaseModel, Field, model_validator
from typing import List, Optional, Any

class VoiceNoteRequest(BaseModel):
    transcription: Optional[str] = Field(None, description="The raw transcribed text from the voice note")
    notes: Optional[Any] = Field(None, description="Optional notes list or text")

    @model_validator(mode="before")
    @classmethod
    def normalize_fields(cls, data: Any):
        if isinstance(data, dict):
            if not data.get("transcription") and data.get("notes"):
                raw_notes = data.get("notes")
                if isinstance(raw_notes, list):
                    texts = [f"{n.get('title', '')}: {n.get('content', '')}" if isinstance(n, dict) else str(n) for n in raw_notes]
                    data["transcription"] = "\n".join(texts)
                else:
                    data["transcription"] = str(raw_notes)
        return data

class NotificationItem(BaseModel):
    app: Optional[str] = Field("MobileApp", description="App name, e.g., WhatsApp")
    title: Optional[str] = Field("", description="Notification title")
    text: Optional[str] = Field(None, description="Notification body")
    body: Optional[str] = Field(None, description="Notification body fallback")
    timestamp: Optional[Any] = Field(None, description="Unix timestamp or ISO string")

    @model_validator(mode="before")
    @classmethod
    def normalize_item(cls, data: Any):
        if isinstance(data, dict):
            if not data.get("text") and data.get("body"):
                data["text"] = data["body"]
            if not data.get("app"):
                data["app"] = "MobileApp"
            if not data.get("title"):
                data["title"] = "Notification"
            if not data.get("text"):
                data["text"] = ""
        return data

class NotificationSyncRequest(BaseModel):
    notifications: List[NotificationItem] = Field(..., description="List of intercepted notifications")

class GeofenceExtractRequest(BaseModel):
    prompt: Optional[str] = Field(None, description="The natural language command containing location and task")
    text: Optional[str] = Field(None, description="Fallback text field")

    @model_validator(mode="before")
    @classmethod
    def normalize_prompt(cls, data: Any):
        if isinstance(data, dict):
            if not data.get("prompt") and data.get("text"):
                data["prompt"] = data["text"]
        return data

class DocumentTextUploadRequest(BaseModel):
    filename: str = Field(..., max_length=255, description="The name to give to this text document, e.g., Scanned_Receipt.txt")
    content: str = Field(..., max_length=1_000_000, description="The raw OCR text extracted by the mobile app (max 1MB)")
    workspace_id: Optional[str] = Field(None, description="Optional workspace ID to attach the document to")

class VoiceAskRequest(BaseModel):
    question: Optional[str] = Field(None, description="The spoken question or prompt from the user")
    transcription: Optional[str] = Field(None, description="Alternative transcription field")
    workspace_id: Optional[str] = Field(None, description="Optional workspace ID for grounded retrieval")

    @model_validator(mode="before")
    @classmethod
    def normalize_question(cls, data: Any):
        if isinstance(data, dict):
            if not data.get("question") and data.get("transcription"):
                data["question"] = data["transcription"]
            elif not data.get("transcription") and data.get("question"):
                data["transcription"] = data["question"]
        return data

