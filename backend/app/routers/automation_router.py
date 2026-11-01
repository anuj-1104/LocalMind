from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException, Depends
from bson import ObjectId

from database import get_db
from dependencies import get_current_user_id
from schemas.automation_schema import AutomationRequest
from services.automation_service import execute_command, AutomationError, ALLOWED_COMMANDS
from utils.object_id import serialize_list

router = APIRouter(prefix="/api/automation", tags=["Automation"])


@router.post("/execute")
def execute(payload: AutomationRequest, user_id: ObjectId = Depends(get_current_user_id)):
    if payload.command not in ALLOWED_COMMANDS:
        raise HTTPException(status_code=400, detail=f"Command not allowed. Allowed: {sorted(ALLOWED_COMMANDS)}")

    db = get_db()
    try:
        result = execute_command(payload.command)
    except AutomationError as exc:
        db.automation_logs.insert_one({
            "user_id": user_id, "command": payload.command, "success": False,
            "error": str(exc), "created_at": datetime.now(timezone.utc),
        })
        raise HTTPException(status_code=500, detail=str(exc))

    db.automation_logs.insert_one({
        "user_id": user_id, "command": payload.command, "success": True,
        "error": None, "created_at": datetime.now(timezone.utc),
    })

    return {"success": True, "message": "Command executed", "data": result}


@router.get("/history")
def history(user_id: ObjectId = Depends(get_current_user_id)):
    db = get_db()
    logs = db.automation_logs.find({"user_id": user_id}).sort("created_at", -1).limit(50)
    return {"success": True, "message": "Success", "data": serialize_list(list(logs))}
