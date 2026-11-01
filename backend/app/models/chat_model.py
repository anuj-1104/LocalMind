from datetime import datetime, timezone
from bson import ObjectId


def new_chat_session(
    user_id: ObjectId,
    title: str,
    workspace_id: ObjectId = None,
) -> dict:
    now = datetime.now(timezone.utc)
    return {
        "user_id": user_id,
        "title": title,
        "workspace_id": workspace_id,
        "created_at": now,
        "updated_at": now,
    }


def new_chat_message(session_id: ObjectId, user_id: ObjectId, role: str, content: str) -> dict:
    return {
        "session_id": session_id,
        "user_id": user_id,
        "role": role,
        "content": content,
        "created_at": datetime.now(timezone.utc),
    }
