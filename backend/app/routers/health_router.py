import socket

from fastapi import APIRouter

from database import is_db_connected
from services.ollama_service import ollama_service

router = APIRouter(prefix="/api/health", tags=["Health"])


@router.get("")
def health():
    db_ok = is_db_connected()
    ollama_ok = ollama_service.is_running()
    return {
        "success": True,
        "message": "Success",
        "data": {
            "service": "localmind-ai",
            "port": 8000,
            "hostname": socket.gethostname(),
            "status": "healthy" if (db_ok and ollama_ok) else "degraded",
            "database": "connected" if db_ok else "disconnected",
            "engine": "sqlite (WAL mode)",
            "sqlite": "connected" if db_ok else "disconnected",
            "mongodb": "connected" if db_ok else "disconnected",  # backward compatibility
            "ollama": "running" if ollama_ok else "not running",
        },
    }


@router.get("/ollama")
def health_ollama():
    running = ollama_service.is_running()
    model_available = ollama_service.is_model_available() if running else False
    deep_available = (
        ollama_service.is_model_available(ollama_service.model_deep) if running and ollama_service.model_deep else False
    )
    return {
        "success": True,
        "message": "Success",
        "data": {
            "running": running,
            "model": ollama_service.model,
            "model_fast": ollama_service.model_fast,
            "model_deep": ollama_service.model_deep,
            "model_available": model_available,
            "deep_model_available": deep_available,
        },
    }


@router.get("/sqlite")
def health_sqlite():
    connected = is_db_connected()
    return {"success": True, "message": "Success", "data": {"connected": connected, "engine": "sqlite"}}


@router.get("/mongodb")
def health_mongodb():
    connected = is_db_connected()
    return {"success": True, "message": "Success", "data": {"connected": connected, "engine": "sqlite_adapter"}}

