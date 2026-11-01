from datetime import datetime, timezone
from bson import ObjectId


def new_workspace(user_id: ObjectId, name: str, description: str = "") -> dict:
    now = datetime.now(timezone.utc)
    return {
        "user_id": user_id,
        "name": name,
        "description": description or "",
        "document_ids": [],
        "status": "ready",
        "total_chunks": 0,
        "created_at": now,
        "updated_at": now,
    }