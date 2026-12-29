from fastapi.testclient import TestClient

from main import app


def test_health_includes_service_identity():
    client = TestClient(app)
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body.get("success") is True
    data = body.get("data", {})
    assert data.get("service") == "localmind-ai"
    assert data.get("port") == 8000
    assert data.get("hostname")
    assert data.get("engine") == "sqlite (WAL mode)"
