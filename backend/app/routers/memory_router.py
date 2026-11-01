from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException, Depends
from bson import ObjectId

from database import get_db
from dependencies import get_current_user_id
from schemas.memory_schema import MemoryCreateRequest, MemoryUpdateRequest, MemorySearchRequest
from models.memory_model import new_memory
from utils.object_id import serialize_doc, serialize_list, is_valid_object_id

router = APIRouter(prefix="/api/memories", tags=["Memory"])


def _serialize_memory(m: dict) -> dict:
    if not m:
        return m
    d = serialize_doc(m)
    mid = d.get("id") or str(d.get("_id", ""))
    d["memory_id"] = mid
    title = d.get("title") or d.get("key") or ""
    content = d.get("content") or d.get("value") or ""
    d["title"] = title
    d["key"] = title
    d["content"] = content
    d["value"] = content
    return d


@router.post("")
def create_memory(payload: MemoryCreateRequest, user_id: ObjectId = Depends(get_current_user_id)):
    db = get_db()
    title = payload.resolve_title()
    content = payload.resolve_content()
    doc = new_memory(user_id, title, content, payload.category)
    result = db.memories.insert_one(doc)
    doc["_id"] = result.inserted_id
    return {"success": True, "message": "Memory created", "data": _serialize_memory(doc)}


@router.get("")
def list_memories(user_id: ObjectId = Depends(get_current_user_id)):
    db = get_db()
    memories = db.memories.find({"user_id": user_id}).sort("created_at", -1)
    return {"success": True, "message": "Success", "data": [_serialize_memory(m) for m in list(memories)]}


@router.get("/search")
def search_memories_get(q: str = "", user_id: ObjectId = Depends(get_current_user_id)):
    db = get_db()
    regex = {"$regex": q, "$options": "i"}
    results = db.memories.find({
        "user_id": user_id,
        "$or": [{"title": regex}, {"content": regex}, {"category": regex}],
    }).sort("created_at", -1)
    return {"success": True, "message": "Success", "data": serialize_list(list(results))}


@router.get("/{memory_id}")
def get_memory(memory_id: str, user_id: ObjectId = Depends(get_current_user_id)):
    if not is_valid_object_id(memory_id):
        raise HTTPException(status_code=400, detail="Invalid memory_id")
    db = get_db()
    memory = db.memories.find_one({"_id": ObjectId(memory_id), "user_id": user_id})
    if not memory:
        raise HTTPException(status_code=404, detail="Memory not found")
    return {"success": True, "message": "Success", "data": serialize_doc(memory)}


@router.put("/{memory_id}")
def update_memory(memory_id: str, payload: MemoryUpdateRequest, user_id: ObjectId = Depends(get_current_user_id)):
    if not is_valid_object_id(memory_id):
        raise HTTPException(status_code=400, detail="Invalid memory_id")
    db = get_db()
    memory = db.memories.find_one({"_id": ObjectId(memory_id), "user_id": user_id})
    if not memory:
        raise HTTPException(status_code=404, detail="Memory not found")

    update_fields = {k: v for k, v in payload.dict(exclude_unset=True).items() if v is not None}
    if update_fields:
        update_fields["updated_at"] = datetime.now(timezone.utc)
        db.memories.update_one({"_id": ObjectId(memory_id)}, {"$set": update_fields})

    memory = db.memories.find_one({"_id": ObjectId(memory_id)})
    return {"success": True, "message": "Memory updated", "data": serialize_doc(memory)}


@router.delete("/{memory_id}")
def delete_memory(memory_id: str, user_id: ObjectId = Depends(get_current_user_id)):
    if not is_valid_object_id(memory_id):
        raise HTTPException(status_code=400, detail="Invalid memory_id")
    db = get_db()
    memory = db.memories.find_one({"_id": ObjectId(memory_id), "user_id": user_id})
    if not memory:
        raise HTTPException(status_code=404, detail="Memory not found")
    db.memories.delete_one({"_id": ObjectId(memory_id)})
    return {"success": True, "message": "Memory deleted", "data": None}


@router.post("/search")
def search_memories(payload: MemorySearchRequest, user_id: ObjectId = Depends(get_current_user_id)):
    db = get_db()
    regex = {"$regex": payload.query, "$options": "i"}
    results = db.memories.find({
        "user_id": user_id,
        "$or": [{"title": regex}, {"content": regex}, {"category": regex}],
    }).sort("created_at", -1)
    return {"success": True, "message": "Success", "data": serialize_list(list(results))}
