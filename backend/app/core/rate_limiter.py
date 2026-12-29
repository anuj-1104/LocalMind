import time
import threading
from collections import defaultdict
from typing import Dict, List
from fastapi import Request, HTTPException, status
from config import settings


class InMemoryRateLimiter:
    """Thread-safe sliding-window in-memory rate limiter."""

    TRUSTED_PROXIES = {"127.0.0.1", "::1", "localhost", "testclient"}

    def __init__(self, requests_limit: int = 20, window_seconds: int = 60):
        self.requests_limit = requests_limit
        self.window_seconds = window_seconds
        self._records: Dict[str, List[float]] = defaultdict(list)
        self._lock = threading.Lock()

    def _get_client_identifier(self, request: Request) -> str:
        client = request.client
        peer_ip = client.host if client else "127.0.0.1"
        if peer_ip in self.TRUSTED_PROXIES:
            forwarded = request.headers.get("X-Forwarded-For")
            if forwarded:
                return forwarded.split(",")[0].strip()
        return peer_ip

    def check(self, request: Request):
        limit = getattr(settings, "AUTH_RATE_LIMIT_PER_MINUTE", self.requests_limit)
        window = getattr(settings, "AUTH_RATE_LIMIT_WINDOW_SECONDS", self.window_seconds)

        if limit <= 0:
            return

        client_ip = self._get_client_identifier(request)
        now = time.time()

        with self._lock:
            cutoff = now - window
            timestamps = [t for t in self._records[client_ip] if t > cutoff]

            if len(timestamps) >= limit:
                retry_after = int(max(1.0, timestamps[0] + window - now))
                self._records[client_ip] = timestamps
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=f"Rate limit exceeded. Maximum {limit} requests per {window} seconds.",
                    headers={"Retry-After": str(retry_after)},
                )

            timestamps.append(now)
            self._records[client_ip] = timestamps

            if len(self._records) > 5000:
                expired_ips = [ip for ip, ts in self._records.items() if not ts or ts[-1] <= cutoff]
                for ip in expired_ips:
                    del self._records[ip]

    def reset(self):
        with self._lock:
            self._records.clear()


auth_rate_limiter = InMemoryRateLimiter()


def rate_limit_auth(request: Request):
    auth_rate_limiter.check(request)
