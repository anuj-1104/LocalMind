from fastapi.testclient import TestClient
from main import app
from dependencies import _USER_CACHE
import uuid

client = TestClient(app)


def test_logout_revokes_access_token_and_evicts_cache():
    email = f"logout_test_{uuid.uuid4().hex[:8]}@example.com"
    reg_res = client.post(
        "/api/auth/register",
        json={"name": "Logout Tester", "email": email, "password": "Password123!"},
    )
    assert reg_res.status_code == 200, reg_res.text
    data = reg_res.json()["data"]
    access_token = data["access_token"]
    refresh_token = data["refresh_token"]
    user_id = data["user"]["id"]

    # Verify access token works
    headers = {"Authorization": f"Bearer {access_token}"}
    me_res = client.get("/api/auth/me", headers=headers)
    assert me_res.status_code == 200
    # Cache should be populated
    assert user_id in _USER_CACHE

    # Call logout
    logout_res = client.post("/api/auth/logout", headers=headers, json={"refresh_token": refresh_token})
    assert logout_res.status_code == 200

    # User cache must be evicted
    assert user_id not in _USER_CACHE

    # Access token must now be rejected
    me_after_res = client.get("/api/auth/me", headers=headers)
    assert me_after_res.status_code == 401
    res_text = (me_after_res.json().get("detail") or me_after_res.json().get("message") or "").lower()
    assert "revoked" in res_text

    # Refresh token must also be rejected
    refresh_res = client.post("/api/auth/refresh", json={"refresh_token": refresh_token})
    assert refresh_res.status_code == 401
    ref_text = (refresh_res.json().get("detail") or refresh_res.json().get("message") or "").lower()
    assert "revoked" in ref_text


def test_logout_with_bearer_only_invalidates_refresh_token_too():
    email = f"logout_bearer_{uuid.uuid4().hex[:8]}@example.com"
    reg_res = client.post(
        "/api/auth/register",
        json={"name": "Bearer Logout", "email": email, "password": "Password123!"},
    )
    assert reg_res.status_code == 200
    data = reg_res.json()["data"]
    access_token = data["access_token"]
    refresh_token = data["refresh_token"]

    headers = {"Authorization": f"Bearer {access_token}"}
    # Logout with only bearer header
    logout_res = client.post("/api/auth/logout", headers=headers)
    assert logout_res.status_code == 200

    # Calling refresh must be rejected because the session/access token was revoked
    refresh_res = client.post("/api/auth/refresh", json={"refresh_token": refresh_token})
    assert refresh_res.status_code == 401
    ref_text = (refresh_res.json().get("detail") or refresh_res.json().get("message") or "").lower()
    assert "revoked" in ref_text
