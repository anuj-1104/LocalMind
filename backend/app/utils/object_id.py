from datetime import datetime, date
from bson import ObjectId
from bson.errors import InvalidId


def is_valid_object_id(value: str) -> bool:
    if not value or not isinstance(value, (str, bytes, ObjectId)):
        return False
    try:
        return ObjectId.is_valid(value)
    except (InvalidId, TypeError):
        return False


def to_object_id(value: str) -> ObjectId:
    if not is_valid_object_id(value):
        raise ValueError(f"Invalid ObjectId: {value}")
    return ObjectId(value)


def serialize_doc(doc: dict) -> dict:
    """Convert a document's ObjectId and datetime fields to strings recursively."""
    if doc is None:
        return None
    result = dict(doc)
    if "_id" in result:
        id_str = str(result["_id"])
        result["_id"] = id_str
        result["id"] = id_str
        if "document_id" not in result:
            result["document_id"] = id_str
    for key in ("user_id", "session_id", "document_id", "workspace_id"):
        if key in result and isinstance(result[key], ObjectId):
            result[key] = str(result[key])
    for key, value in list(result.items()):
        if isinstance(value, ObjectId):
            result[key] = str(value)
        elif isinstance(value, (datetime, date)):
            result[key] = value.isoformat()
        elif isinstance(value, list):
            result[key] = [
                str(x) if isinstance(x, ObjectId) else (x.isoformat() if isinstance(x, (datetime, date)) else x)
                for x in value
            ]
        elif isinstance(value, dict):
            result[key] = serialize_doc(value)
    return result


def serialize_list(docs) -> list:
    return [serialize_doc(d) for d in docs]
