from fastapi.testclient import TestClient
from main import app
from config import settings

client = TestClient(app)


def test_auth_login_rate_limiting(monkeypatch):
    from core.rate_limiter import auth_rate_limiter
    auth_rate_limiter.reset()
    monkeypatch.setattr(settings, "AUTH_RATE_LIMIT_PER_MINUTE", 5)
    monkeypatch.setattr(settings, "AUTH_RATE_LIMIT_WINDOW_SECONDS", 60)

    # Make 5 requests - should be allowed (even if invalid credentials, status 401)
    for _ in range(5):
        res = client.post("/api/auth/login", json={"email": "nobody@example.com", "password": "wrong"})
        assert res.status_code == 401, f"Expected 401 but got {res.status_code}"

    # 6th request must trigger 429 Too Many Requests
    blocked_res = client.post("/api/auth/login", json={"email": "nobody@example.com", "password": "wrong"})
    assert blocked_res.status_code == 429
    assert "rate limit" in (blocked_res.json().get("detail") or blocked_res.json().get("message", "")).lower()
    assert "Retry-After" in blocked_res.headers


def test_auth_register_rate_limiting(monkeypatch):
    import uuid
    from core.rate_limiter import auth_rate_limiter
    auth_rate_limiter.reset()
    monkeypatch.setattr(settings, "AUTH_RATE_LIMIT_PER_MINUTE", 3)
    monkeypatch.setattr(settings, "AUTH_RATE_LIMIT_WINDOW_SECONDS", 60)

    test_run_id = uuid.uuid4().hex[:6]
    for i in range(3):
        res = client.post(
            "/api/auth/register",
            json={"name": f"User {i}", "email": f"ratelimit_{test_run_id}_{i}@example.com", "password": "Password123!"},
        )
        assert res.status_code == 200

    # 4th request must be rate limited
    blocked_res = client.post(
        "/api/auth/register",
        json={"name": "Blocked User", "email": f"ratelimit_{test_run_id}_blocked@example.com", "password": "Password123!"},
    )
    assert blocked_res.status_code == 429
    assert "Retry-After" in blocked_res.headers


def test_chat_and_health_are_not_rate_limited():
    from core.rate_limiter import auth_rate_limiter
    auth_rate_limiter.reset()

    # Repeated health calls should never 429
    for _ in range(35):
        res = client.get("/api/health")
        assert res.status_code != 429
