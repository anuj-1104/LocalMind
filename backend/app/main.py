from contextlib import asynccontextmanager
from fastapi import FastAPI, Request, status, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from starlette.middleware.gzip import DEFAULT_EXCLUDED_CONTENT_TYPES
import os
from starlette.responses import JSONResponse, FileResponse
from fastapi.exceptions import RequestValidationError 
from starlette.exceptions import HTTPException as StarletteHTTPException
from config import settings
from core.logging_config import configure_logging
from database import connect_to_db, close_db_connection

from routers import (
    auth_router,
    chat_router,
    document_router,
    memory_router,
    automation_router,
    health_router,
    workspace_router,
    stream_router,
    mobile_router,
    voice_router,
    user_graph_router,
    search_router,
    ai_router,
    admin_router,
)

logger = configure_logging()

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup logic
    logger.info("Starting %s (%s)", settings.APP_NAME, settings.APP_ENV)
    connect_to_db()

    # Reconcile orphaned background document jobs from previous unclean shutdowns
    try:
        from database import get_db
        import psutil
        from datetime import datetime as _dt, timezone as _tz
        db = get_db()
        stuck_docs = list(db.documents.find({"status": "processing"}))
        current_pid = os.getpid()
        for sdoc in stuck_docs:
            pid = sdoc.get("worker_pid")
            is_active = False
            if pid and pid == current_pid:
                is_active = True
            elif pid and psutil.pid_exists(pid):
                try:
                    proc = psutil.Process(pid)
                    if proc.is_running() and "python" in proc.name().lower():
                        is_active = True
                except Exception:
                    is_active = False

            if not is_active:
                logger.warning(
                    "Reconciling orphaned processing document: doc_id=%s, filename=%s (worker_pid=%s dead)",
                    sdoc.get("_id"), sdoc.get("original_filename"), pid
                )
                db.documents.update_one(
                    {"_id": sdoc["_id"]},
                    {"$set": {
                        "status": "failed",
                        "error_message": "Processing interrupted by server restart. Please click Re-index to retry.",
                        "updated_at": _dt.now(_tz.utc),
                    }}
                )
    except Exception as recon_exc:
        logger.warning("Could not reconcile stuck documents on startup: %s", recon_exc)

    try:
        from services.rag_service import get_embedder
        logger.info("Pre-warming embedding model '%s'...", settings.EMBEDDING_MODEL_NAME)
        get_embedder()
        logger.info("Embedding model pre-warmed successfully.")
    except Exception as exc:
        logger.warning("Could not pre-warm embedding model: %s", exc)

    yield  # <-- app runs here

    # Shutdown logic
    close_db_connection()

app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    lifespan=lifespan
)

_CORS_ALLOW_ORIGINS = [
    o.strip()
    for o in os.getenv(
        "CORS_ALLOW_ORIGINS",
        "http://127.0.0.1:8000,http://localhost:8000,http://127.0.0.1:5173,http://localhost:5173",
    ).split(",")
    if o.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_CORS_ALLOW_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.add_middleware(
    GZipMiddleware,
    minimum_size=1000,
    exclude_content_types=(*DEFAULT_EXCLUDED_CONTENT_TYPES, "application/vnd.android.package-archive"),
)

@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"success": exc.status_code < 400, "message": str(exc.detail), "data": None},
        headers=exc.headers,
    )

@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={"success": False, "message": "Validation error", "data": exc.errors()},
    )

@app.exception_handler(Exception)
async def generic_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled error: %s", exc)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"success": False, "message": "Internal server error", "data": None},
    )

from fastapi import APIRouter

# Routers (exported as APIRouter objects from `routers/__init__.py`)
from routers.health_router import health as health_check_fn
app.include_router(health_router)

@app.get("/health", tags=["Health & Diagnostics"])
def health_probe():
    return health_check_fn()

app.include_router(auth_router)
app.include_router(chat_router)
app.include_router(document_router)
app.include_router(workspace_router)
app.include_router(memory_router)

# Mount singular /api/memory alias for mobile frontend compatibility
from routers.memory_router import (
    create_memory, list_memories, search_memories_get, get_memory, update_memory, delete_memory
)

memory_singular = APIRouter(prefix="/api/memory", tags=["Memory (Alias)"], include_in_schema=False)
memory_singular.add_api_route("", create_memory, methods=["POST"])
memory_singular.add_api_route("", list_memories, methods=["GET"])
memory_singular.add_api_route("/search", search_memories_get, methods=["GET"])
memory_singular.add_api_route("/{memory_id}", get_memory, methods=["GET"])
memory_singular.add_api_route("/{memory_id}", update_memory, methods=["PUT"])
memory_singular.add_api_route("/{memory_id}", delete_memory, methods=["DELETE"])
app.include_router(memory_singular)

app.include_router(automation_router)
app.include_router(stream_router)
app.include_router(mobile_router)
app.include_router(voice_router)
app.include_router(user_graph_router)

from routers.user_graph_router import get_interest_graph
app.add_api_route("/api/user-graph", get_interest_graph, methods=["GET"], tags=["User Persona & Knowledge Graph (Alias)"], include_in_schema=False)

app.include_router(search_router)
app.include_router(ai_router)
app.include_router(admin_router)

from bson import ObjectId
import datetime
from database import get_db
from dependencies import get_current_user_id

devices_router = APIRouter(prefix="/api/devices", tags=["Devices"])

@devices_router.post("/register")
def register_device(payload: dict, user_id: ObjectId = Depends(get_current_user_id)):
    db = get_db()
    device_id = payload.get("device_id") or "device_unknown"
    db.devices.update_one(
        {"device_id": device_id, "user_id": user_id},
        {"$set": {**payload, "user_id": user_id, "updated_at": datetime.datetime.now(datetime.timezone.utc)}},
        upsert=True
    )
    return {"success": True, "message": "Device registered successfully", "data": payload}

@devices_router.get("")
def list_devices(user_id: ObjectId = Depends(get_current_user_id)):
    db = get_db()
    devices = list(db.devices.find({"user_id": user_id}))
    from utils.object_id import serialize_list
    return {"success": True, "message": "Devices retrieved", "data": serialize_list(devices)}

app.include_router(devices_router)



@app.get("/ready", tags=["Health & Diagnostics"])
def server_ready():
    try:
        from database import get_db
        db = get_db()
        db.users.find_one({})
    except Exception as exc:
        logger.error("Readiness probe failed: %s", exc)
        raise HTTPException(status_code=503, detail="Database not ready")
    return {"status": "ready", "app": settings.APP_NAME, "offline": True}



@app.api_route("/download/apk", methods=["GET", "HEAD"], tags=["Mobile Distribution"], operation_id="download_apk_file")
def download_apk():
    candidate_paths = [
        os.getenv("APK_PATH", ""),
        os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "LocalMind.apk"),
        os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "LocalMind_AI.apk"),
        os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "public_apk", "LocalMind.apk"),
        os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "website", "public", "LocalMind.apk"),
        os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "website", "public", "LocalMind_AI.apk"),
        r"D:\Project_MCA_SEM3\LocalMindMobile\android\app\build\outputs\apk\release\app-release.apk",
        r"D:\Project_MCA_SEM3\LocalMindMobile\Localmind.apk",
    ]
    # Filter existing paths and pick the newest by modification time
    existing = [p for p in candidate_paths if p and os.path.exists(p)]
    if not existing:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="APK not found")

    existing.sort(key=lambda p: os.path.getmtime(p), reverse=True)
    apk_path = existing[0]

    return FileResponse(
        path=apk_path,
        media_type="application/vnd.android.package-archive",
        filename="LocalMind.apk"
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=settings.PORT)
   