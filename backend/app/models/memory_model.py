from datetime import datetime, timezone
from bson import ObjectId


def new_memory(user_id: ObjectId, title: str, content: str, category: str) -> dict:
    now = datetime.now(timezone.utc)
    return {
        "user_id": user_id,
        "title": title,
        "content": content,
        "category": category,
        "created_at": now,
        "updated_at": now,
    }
