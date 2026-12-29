from datetime import datetime, timezone
from bson import ObjectId


def new_document(
    user_id: ObjectId,
    original_filename: str,
    stored_filename: str,
    file_type: str,
    file_path: str,
    total_chunks: int,
    workspace_id: ObjectId = None,
) -> dict:
    return {
        "user_id": user_id,
        "original_filename": original_filename,
        "stored_filename": stored_filename,
        "file_type": file_type,
        "file_path": file_path,
        "total_chunks": total_chunks,
        "workspace_id": workspace_id,
        "status": "processing",
        "uploaded_at": datetime.now(timezone.utc),
    }
