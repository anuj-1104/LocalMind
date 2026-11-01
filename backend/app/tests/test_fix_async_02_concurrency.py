import asyncio
import time
import pytest
from httpx import AsyncClient, ASGITransport
from unittest.mock import patch

from main import app
from core.security import create_access_token
from database import get_db
from models.user_model import new_user_document


@pytest.mark.anyio
async def test_slow_research_does_not_block_health():
    """
    Reproduces ASYNC-02:
    When run_research is an 'async def' route executing synchronous blocking code,
    it blocks the asyncio event loop. Concurrent requests to /api/health are starved.
    When properly offloaded (e.g. sync 'def' or run_in_threadpool),
    /api/health responds concurrently in < 0.2s while research is still running.
    """
    db = get_db()
    user = db.users.find_one({"email": "async02_test@example.com"})
    if not user:
        doc = new_user_document("Async02 Test", "async02_test@example.com", "hash")
        res = db.users.insert_one(doc)
        user_id = res.inserted_id
    else:
        user_id = user["_id"]

    token = create_access_token({"sub": str(user_id)})
    headers = {"Authorization": f"Bearer {token}"}

    def slow_chat(*args, **kwargs):
        time.sleep(1.2)  # Simulate 1.2s Ollama inference
        return '{"executive_summary": "Test", "key_findings": [], "conflicting_viewpoints": [], "sources": []}'

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        with patch("services.ollama_service.ollama_service.chat", side_effect=slow_chat), \
             patch("services.ollama_service.ollama_service.is_running", return_value=True):
            
            # Start slow research task
            research_task = asyncio.create_task(
                client.post("/api/ai/research", json={"query": "quantum computing"}, headers=headers)
            )

            # Give task 0.1s to enter execution
            await asyncio.sleep(0.1)

            # Measure how long /api/health takes while research is active
            t0 = time.perf_counter()
            health_resp = await client.get("/api/health")
            health_latency = time.perf_counter() - t0

            # Await completion of research
            research_resp = await research_task

            assert health_resp.status_code == 200
            assert research_resp.status_code == 200
            
            # If the event loop was blocked, health_latency would be ~1.1s+.
            # If unblocked, health_latency is < 0.35s.
            assert health_latency < 0.35, f"Event loop was blocked! Health latency: {health_latency:.3f}s"
