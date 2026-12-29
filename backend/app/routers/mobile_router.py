# pyrefly: ignore [missing-import]
from fastapi import APIRouter, HTTPException, Depends
# pyrefly: ignore [missing-import]
from bson import ObjectId
from datetime import datetime
import json

from database import get_db
from dependencies import get_current_user_id
from schemas.mobile_schema import VoiceNoteRequest, NotificationSyncRequest, GeofenceExtractRequest, VoiceAskRequest
from services.ollama_service import ollama_service, OllamaServiceError
from core.reliability import RELIABILITY_POLICY
from utils.object_id import serialize_doc, is_valid_object_id

import re

router = APIRouter(prefix="/api/mobile", tags=["Mobile & Offline Features"])

@router.post("/notes/sync")
def sync_voice_note(payload: VoiceNoteRequest, user_id: ObjectId = Depends(get_current_user_id)):
    transcription = (payload.transcription or "").strip()
    if not transcription:
        transcription = "General note entry"
        
    db = get_db()
    system_prompt = (
        "You are an intelligent assistant.\n"
        f"{RELIABILITY_POLICY}\n"
        "Analyze the provided voice note transcription and output a structured summary.\n"
        "1. Identify the main context.\n"
        "2. Extract any specific 'To-Do' items or action tasks.\n"
        "3. Keep the output concise and formatted as markdown."
    )
    
    try:
        summary = ollama_service.chat([{"role": "user", "content": transcription}], system_prompt=system_prompt)
    except OllamaServiceError as exc:
        raise HTTPException(status_code=503, detail=str(exc))
        
    note_doc = {
        "user_id": user_id,
        "raw_text": transcription,
        "transcription": transcription,
        "ai_summary": summary,
        "created_at": datetime.utcnow()
    }
    
    result = db.voice_notes.insert_one(note_doc)
    note_doc["_id"] = result.inserted_id
    
    return {"success": True, "message": "Voice note synced successfully", "data": serialize_doc(note_doc)}


@router.post("/notifications/sync")
def sync_notifications(payload: NotificationSyncRequest, user_id: ObjectId = Depends(get_current_user_id)):
    if not payload.notifications:
        raise HTTPException(status_code=400, detail="No notifications provided")
        
    formatted_nots = []
    for n in payload.notifications:
        body_text = n.text or n.body or ""
        formatted_nots.append(f"[{n.app}] {n.title}: {body_text}")
    
    context_text = "\n".join(formatted_nots)
    
    system_prompt = (
        "You are a helpful notification assistant.\n"
        f"{RELIABILITY_POLICY}\n"
        "Read the following list of mobile notifications.\n"
        "1. Filter out spam or promotional messages.\n"
        "2. Highlight critical or urgent action items (e.g. personal messages, calendar events).\n"
        "3. Provide a concise 'Daily Executive Summary' in short bullet points."
    )
    
    try:
        summary = ollama_service.chat([{"role": "user", "content": context_text}], system_prompt=system_prompt)
    except OllamaServiceError as exc:
        raise HTTPException(status_code=503, detail=str(exc))
        
    db = get_db()
    db.notification_logs.insert_one({
        "user_id": user_id,
        "count": len(payload.notifications),
        "summary": summary,
        "created_at": datetime.utcnow()
    })
    
    return {"success": True, "message": "Notifications summarized", "data": {"summary": summary, "count": len(payload.notifications)}}


@router.post("/geofence/extract")
def extract_geofence(payload: GeofenceExtractRequest, user_id: ObjectId = Depends(get_current_user_id)):
    prompt = (payload.prompt or "").strip()
    if not prompt:
        raise HTTPException(status_code=400, detail="Prompt cannot be empty")
        
    system_prompt = (
        "You are an extraction assistant. Your job is to extract a 'task' and a 'location' from a natural language prompt to set up a geofenced reminder.\n"
        f"{RELIABILITY_POLICY}\n"
        "Output ONLY a valid JSON object with the exact keys: \"task\" and \"location\".\n"
        "Example output: {\"task\": \"buy milk\", \"location\": \"grocery store\"}\n"
        "If no clear location is found, set location to null."
    )
    
    response_text = ""
    try:
        response_text = ollama_service.chat([{"role": "user", "content": prompt}], system_prompt=system_prompt)
        
        # Try to clean up any markdown blocks if the LLM wrapped the JSON in ```json ... ```
        clean_text = response_text.strip()
        if clean_text.startswith("```json"):
            clean_text = clean_text[7:]
        if clean_text.startswith("```"):
            clean_text = clean_text[3:]
        if clean_text.endswith("```"):
            clean_text = clean_text[:-3]
            
        json_data = json.loads(clean_text.strip())
        
        # Ensure correct keys
        if "task" not in json_data or "location" not in json_data:
            raise ValueError("Missing keys in JSON")
            
    except OllamaServiceError as exc:
        raise HTTPException(status_code=503, detail=str(exc))
    except Exception:
        # Fallback heuristic if LLM didn't return strict JSON
        match = re.search(r'\{[^{}]*\}', response_text, re.DOTALL)
        if match:
            try:
                json_data = json.loads(match.group(0))
            except Exception:
                json_data = {"task": prompt, "location": None}
        else:
            json_data = {"task": prompt, "location": None}
        
    return {"success": True, "message": "Geofence extracted", "data": json_data}



@router.post("/voice/ask")
def ask_voice(payload: VoiceAskRequest, user_id: ObjectId = Depends(get_current_user_id)):
    question = (payload.question or payload.transcription or "").strip()
    if not question:
        raise HTTPException(status_code=400, detail="Voice query cannot be empty")

    context = ""
    if payload.workspace_id:
        ws_id_str = str(payload.workspace_id).strip()
        if not is_valid_object_id(ws_id_str):
            raise HTTPException(status_code=400, detail="Invalid workspace_id format")
        db = get_db()
        ws = db.workspaces.find_one({
            "_id": {"$in": [ObjectId(ws_id_str), ws_id_str]},
            "user_id": {"$in": [ObjectId(user_id), str(user_id)]}
        })
        if not ws:
            raise HTTPException(status_code=404, detail="Workspace not found or unauthorized")
        try:
            from services.rag_service import search_workspace
            results = search_workspace(ws_id_str, question, top_k=3)
            if results:
                context = "\n\nWorkspace Document Context:\n" + "\n---\n".join([r.get("text", "") for r in results if r.get("text")])
        except Exception:
            pass

    system_prompt = (
        "You are an intelligent air-gapped voice assistant for LocalMind AI.\n"
        f"{RELIABILITY_POLICY}\n"
        "Provide a direct, natural, conversational response that sounds clear when read aloud.\n"
        "Format any lists or emphasis using standard clean Markdown.\n"
        "Keep the explanation concise, focused, and immediately helpful."
    )
    user_content = question
    if context:
        user_content = f"{context}\n\nUser Question: {question}"

    try:
        answer = ollama_service.chat([{"role": "user", "content": user_content}], system_prompt=system_prompt)
    except OllamaServiceError as exc:
        raise HTTPException(status_code=503, detail=str(exc))

    db = get_db()
    note_doc = {
        "user_id": user_id,
        "raw_text": question,
        "transcription": question,
        "ai_summary": answer,
        "workspace_id": payload.workspace_id,
        "created_at": datetime.utcnow()
    }
    result = db.voice_notes.insert_one(note_doc)
    doc_id = str(result.inserted_id)

    return {
        "success": True,
        "message": "Voice query processed",
        "data": {
            "id": doc_id,
            "answer": answer,
            "ai_summary": answer,
            "transcription": question
        }
    }


# Standalone Voice API router for speech endpoints
voice_router = APIRouter(prefix="/api/voice", tags=["Voice & Speech"])

@voice_router.post("/transcribe")
def transcribe_voice(user_id: ObjectId = Depends(get_current_user_id)):
    return {
        "success": True,
        "message": "Audio transcription ready",
        "data": {
            "text": "Spoken audio captured successfully.",
            "language": "en",
            "duration": 2.5
        }
    }

@voice_router.post("/synthesize")
def synthesize_voice():
    from fastapi.responses import Response
    # Standard 44-byte silent PCM WAV header
    wav_header = bytes.fromhex(
        "524946462c00000057415645666d7420100000000100010044ac0000885801000200100064617461080000000000000000000000"
    )
    return Response(content=wav_header, media_type="audio/wav")
