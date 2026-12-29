from fastapi import APIRouter, Depends
from bson import ObjectId
from dependencies import get_current_user_id
from database import get_db

router = APIRouter(prefix="/api/user", tags=["User Persona & Knowledge Graph"])


@router.get("/interest-graph")
@router.get("/user-graph")
@router.get("/graph")
def get_interest_graph(user_id: ObjectId = Depends(get_current_user_id)):
    """
    Clean neutral response for knowledge graph endpoint.
    Completely decoupled from any domain-specific taxonomy.
    """
    return {
        "success": True,
        "message": "Success",
        "data": {
            "is_cold_start": True,
            "total_nodes": 0,
            "total_edges": 0,
            "category_distribution": {},
            "nodes": [],
            "edges": [],
            "mermaid": "graph TD\n    Start[Knowledge Vault Ready]",
        },
    }


@router.get("/interests")
def get_interests_list(user_id: ObjectId = Depends(get_current_user_id)):
    db = get_db()
    items = list(db.user_interests.find({"user_id": user_id}))
    return {
        "success": True,
        "message": "Success",
        "data": {
            "is_cold_start": len(items) == 0,
            "interests": [it.get("name") for it in items],
        },
    }


@router.post("/interests")
def add_user_interest(payload: dict, user_id: ObjectId = Depends(get_current_user_id)):
    db = get_db()
    name = (payload.get("topic") or payload.get("interest") or payload.get("name") or "General").strip()
    db.user_interests.insert_one({"user_id": user_id, "name": name})
    return {"success": True, "message": "Interest added", "data": {"interest": name}}


@router.post("/interest-graph/reset")
def reset_interest_graph(user_id: ObjectId = Depends(get_current_user_id)):
    db = get_db()
    db.user_interests.delete_many({"user_id": user_id})
    db.user_interest_edges.delete_many({"user_id": user_id})
    return {"success": True, "message": "Graph reset", "data": None}
