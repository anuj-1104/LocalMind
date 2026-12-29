import time
from typing import Dict, Tuple, Optional
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from bson import ObjectId

from core.security import decode_access_token, TokenError
from database import get_db
from utils.object_id import is_valid_object_id

bearer_scheme = HTTPBearer()

_USER_CACHE: Dict[str, Tuple[dict, float]] = {}
USER_CACHE_TTL_SECONDS = 60.0


def _get_cached_user(user_id_str: str) -> Optional[dict]:
    entry = _USER_CACHE.get(user_id_str)
    if entry:
        user, expire_at = entry
        if time.time() < expire_at:
            return user
        _USER_CACHE.pop(user_id_str, None)
    return None


def _set_cached_user(user_id_str: str, user: dict):
    if len(_USER_CACHE) > 2000:
        _USER_CACHE.clear()
    _USER_CACHE[user_id_str] = (user, time.time() + USER_CACHE_TTL_SECONDS)


def evict_cached_user(user_id_str: str):
    _USER_CACHE.pop(str(user_id_str), None)


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
) -> dict:
    token = credentials.credentials
    try:
        payload = decode_access_token(token)
    except TokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(exc),
            headers={"WWW-Authenticate": "Bearer"},
        )

    if payload.get("type") == "refresh":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token cannot be used for API access",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user_id = payload.get("sub")
    if not user_id or not is_valid_object_id(user_id):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token payload")

    try:
        db = get_db()
    except RuntimeError:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Database unavailable")

    jti = payload.get("jti")
    if jti:
        if db.revoked_tokens.find_one({"_id": jti}) or db.revoked_tokens.find_one({"jti": jti}):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Token has been revoked",
                headers={"WWW-Authenticate": "Bearer"},
            )

    cached = _get_cached_user(user_id)
    if cached is not None:
        return cached

    user = db.users.find_one({"_id": ObjectId(user_id)})
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")

    _set_cached_user(user_id, user)
    return user


def get_current_user_id(user: dict = Depends(get_current_user)) -> ObjectId:
    return user["_id"]
