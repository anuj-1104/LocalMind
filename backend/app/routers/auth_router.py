import uuid
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, HTTPException, Depends, Request, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pymongo.errors import DuplicateKeyError

from database import get_db
from schemas.auth_schema import RegisterRequest, LoginRequest, RefreshRequest
from models.user_model import new_user_document
from core.security import hash_password, verify_password, create_access_token, create_refresh_token, decode_access_token, TokenError
from dependencies import get_current_user, evict_cached_user
from core.rate_limiter import rate_limit_auth
from utils.object_id import serialize_doc, is_valid_object_id
from bson import ObjectId

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post("/register", dependencies=[Depends(rate_limit_auth)])
def register(payload: RegisterRequest):
    try:
        db = get_db()
    except RuntimeError:
        raise HTTPException(status_code=503, detail="Database unavailable")

    existing = db.users.find_one({"email": payload.email.lower().strip()})
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")

    password_hash = hash_password(payload.password)
    user_doc = new_user_document(payload.name, payload.email, password_hash)

    try:
        result = db.users.insert_one(user_doc)
    except DuplicateKeyError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")

    user_id_str = str(result.inserted_id)
    access_jti = str(uuid.uuid4())
    refresh_jti = str(uuid.uuid4())
    token = create_access_token({"sub": user_id_str, "jti": access_jti})
    refresh = create_refresh_token({"sub": user_id_str, "jti": refresh_jti, "access_jti": access_jti})
    user_doc["_id"] = result.inserted_id
    user_out = serialize_doc(user_doc)
    user_out.pop("password_hash", None)

    return {
        "success": True,
        "message": "Registration successful",
        "data": {
            "access_token": token,
            "refresh_token": refresh,
            "token_type": "bearer",
            "user": user_out,
        },
    }


@router.post("/login", dependencies=[Depends(rate_limit_auth)])
def login(payload: LoginRequest):
    try:
        db = get_db()
    except RuntimeError:
        raise HTTPException(status_code=503, detail="Database unavailable")

    user = db.users.find_one({"email": payload.email.lower().strip()})
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")

    user_id_str = str(user["_id"])
    access_jti = str(uuid.uuid4())
    refresh_jti = str(uuid.uuid4())
    token = create_access_token({"sub": user_id_str, "jti": access_jti})
    refresh = create_refresh_token({"sub": user_id_str, "jti": refresh_jti, "access_jti": access_jti})
    user_out = serialize_doc(user)
    user_out.pop("password_hash", None)

    return {
        "success": True,
        "message": "Login successful",
        "data": {
            "access_token": token,
            "refresh_token": refresh,
            "token_type": "bearer",
            "user": user_out,
        },
    }


@router.post("/refresh")
def refresh_token(payload: RefreshRequest):
    try:
        data = decode_access_token(payload.refresh_token)
        if data.get("type") != "refresh":
            raise HTTPException(status_code=401, detail="Provided token is not a refresh token")
        user_id = data.get("sub")
        if not user_id or not is_valid_object_id(user_id):
            raise HTTPException(status_code=401, detail="Invalid refresh token")
    except TokenError as exc:
        raise HTTPException(status_code=401, detail=str(exc))

    try:
        db = get_db()
    except RuntimeError:
        raise HTTPException(status_code=503, detail="Database unavailable")

    jti = data.get("jti")
    access_jti = data.get("access_jti")
    if jti and (db.revoked_tokens.find_one({"_id": jti}) or db.revoked_tokens.find_one({"jti": jti})):
        raise HTTPException(status_code=401, detail="Refresh token has been revoked")
    if access_jti and (db.revoked_tokens.find_one({"_id": access_jti}) or db.revoked_tokens.find_one({"jti": access_jti})):
        raise HTTPException(status_code=401, detail="Refresh token has been revoked")

    user = db.users.find_one({"_id": ObjectId(user_id)})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")

    # Invalidate previous refresh token on rotation
    if jti:
        db.revoked_tokens.insert_one({
            "_id": jti,
            "jti": jti,
            "user_id": str(user_id),
            "revoked_at": datetime.now(timezone.utc).isoformat(),
        })

    new_access_jti = str(uuid.uuid4())
    new_refresh_jti = str(uuid.uuid4())
    new_access = create_access_token({"sub": str(user["_id"]), "jti": new_access_jti})
    new_refresh = create_refresh_token({"sub": str(user["_id"]), "jti": new_refresh_jti, "access_jti": new_access_jti})

    return {
        "success": True,
        "message": "Token refreshed successfully",
        "data": {
            "access_token": new_access,
            "refresh_token": new_refresh,
            "token_type": "bearer",
        },
    }


@router.post("/logout")
async def logout(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(HTTPBearer(auto_error=False)),
):
    try:
        db = get_db()
    except RuntimeError:
        raise HTTPException(status_code=503, detail="Database unavailable")

    user_id_to_evict = None

    # Revoke access token from Bearer header
    if credentials and credentials.credentials:
        try:
            payload = decode_access_token(credentials.credentials)
            jti = payload.get("jti")
            user_id = payload.get("sub")
            if user_id:
                user_id_to_evict = str(user_id)
            if jti:
                db.revoked_tokens.insert_one({
                    "_id": jti,
                    "jti": jti,
                    "user_id": str(user_id) if user_id else None,
                    "revoked_at": datetime.now(timezone.utc).isoformat(),
                })
        except TokenError:
            pass

    # Revoke refresh token or additional tokens from request body
    try:
        body_bytes = await request.body()
        if body_bytes:
            body = await request.json()
            if isinstance(body, dict):
                r_token = body.get("refresh_token")
                if r_token:
                    try:
                        r_data = decode_access_token(r_token)
                        r_jti = r_data.get("jti")
                        r_user_id = r_data.get("sub")
                        r_access_jti = r_data.get("access_jti")
                        if r_user_id:
                            user_id_to_evict = str(r_user_id)
                        if r_jti:
                            db.revoked_tokens.insert_one({
                                "_id": r_jti,
                                "jti": r_jti,
                                "user_id": str(r_user_id) if r_user_id else None,
                                "revoked_at": datetime.now(timezone.utc).isoformat(),
                            })
                        if r_access_jti:
                            db.revoked_tokens.insert_one({
                                "_id": r_access_jti,
                                "jti": r_access_jti,
                                "user_id": str(r_user_id) if r_user_id else None,
                                "revoked_at": datetime.now(timezone.utc).isoformat(),
                            })
                    except TokenError:
                        pass
    except Exception:
        pass

    if user_id_to_evict:
        evict_cached_user(user_id_to_evict)

    return {
        "success": True,
        "message": "Logged out successfully",
        "data": None,
    }


@router.get("/me")
def get_me(current_user: dict = Depends(get_current_user)):
    user_out = serialize_doc(current_user)
    user_out.pop("password_hash", None)
    return {"success": True, "message": "Success", "data": user_out}

