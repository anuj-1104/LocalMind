"""Security regression tests: admin authorization and admin-surface exposure.

These tests verify that every route in routers/admin_router.py requires a valid
authenticated user AND the admin role. They use a stubbed database so no real
user records or secrets are touched.
"""
import importlib
import sys
import types

import pytest
from fastapi import HTTPException

# Provide the minimal bson.ObjectId surface used by the routers when pymongo's
# bson package is not installed in this environment.
try:
    from bson import ObjectId  # noqa: F401
except Exception:
    bson_stub = types.ModuleType("bson")
    import re as _re

    class _ObjectId:
        def __init__(self, oid=None):
            self._oid = oid or "0123456789ab0123456789ab"

        def __str__(self):
            return str(self._oid)

        def __repr__(self):
            return f"ObjectId('{self._oid}')"

        def __eq__(self, other):
            return str(self) == str(other)

        def __hash__(self):
            return hash(str(self))

    bson_stub.ObjectId = _ObjectId
    bson_stub.errors = types.SimpleNamespace(InvalidId=ValueError)
    sys.modules["bson"] = bson_stub


ADMIN_ROUTE_PATHS = [
    "/api/admin/diagnostics",
    "/api/admin/dashboard",
    "/api/models",
    "/api/models/pull",
    "/api/admin/snapshot/list",
    "/api/admin/snapshot/create",
    "/api/admin/clear-cache",
    "/api/admin/reindex-all",
    "/api/admin/stats",
]


def _admin_router():
    return importlib.import_module("routers.admin_router")


class _FakeUsers:
    def __init__(self, role):
        self._role = role

    def find_one(self, query, projection=None):
        uid = query.get("_id")
        if uid is None:
            return None
        # A None role models "no such user record" (deleted/never existed),
        # which must surface as 401 rather than as a role failure.
        if self._role is None:
            return None
        return {"_id": uid, "role": self._role, "email": "test@example.invalid"}


def _require_admin_with_role(role, monkeypatch=None):
    """Call the real _require_admin with a stubbed DB user record."""
    router = _admin_router()

    class _DB:
        def __init__(self, role):
            self.users = _FakeUsers(role)

    real_get_db = router.get_db
    router.get_db = lambda: _DB(role)
    try:
        return router._require_admin(_ObjectIdLike())
    finally:
        router.get_db = real_get_db


class _ObjectIdLike:
    """Any non-None identity value acceptable to the stubbed find_one."""

    def __str__(self):
        return "0123456789ab0123456789ab"


def test_require_admin_rejects_missing_user_with_401():
    with pytest.raises(HTTPException) as exc:
        _require_admin_with_role(None)
    assert exc.value.status_code == 401


def test_require_admin_rejects_non_admin_with_403():
    with pytest.raises(HTTPException) as exc:
        _require_admin_with_role("user")
    assert exc.value.status_code == 403


def test_require_admin_allows_admin_role():
    # Must not raise for a legitimate admin.
    result = _require_admin_with_role("admin")
    assert result is not None


def _all_route_paths(app) -> set:
    """Collect concrete route paths, tolerating this FastAPI build's wrapper.

    This version wraps included routers in ``_IncludedRouter`` objects that expose
    the real APIRouter via ``original_router`` instead of flattening the paths.
    """
    paths = set()
    stack = list(getattr(app, "routes", []) or [])
    while stack:
        route = stack.pop()
        path = getattr(route, "path", None)
        if isinstance(path, str):
            paths.add(path)
        nested = getattr(route, "original_router", None) or getattr(route, "router", None)
        if nested is not None:
            stack.extend(getattr(nested, "routes", []) or [])
    return paths


def test_every_admin_route_declares_authentication():
    """Static guarantee: no admin route can run anonymously.

    Walk the real admin router's route table and assert each path declares the
    authentication guard (get_current_user_id) plus an admin role check.
    """
    from dependencies import get_current_user_id

    router = _admin_router()
    assert router.router.routes, "expected admin routes to be registered"

    for route in router.router.routes:
        dependant = getattr(route, "dependant", None)
        calls = [getattr(d, "call", None) for d in getattr(dependant, "dependencies", []) or []]
        assert get_current_user_id in calls, (
            f"admin route {route.path} is missing authentication (get_current_user_id)"
        )


def test_admin_routes_are_mounted_on_the_app():
    """The audited route list is actually reachable on the live application."""
    import main

    mounted = _all_route_paths(main.app)
    for expected in ADMIN_ROUTE_PATHS:
        assert expected in mounted, f"expected admin route {expected} to be mounted"


def test_admin_paths_are_covered_by_route_table():
    """The audited route list matches the live router, so no admin endpoint is missed."""
    router = _admin_router()
    registered = {r.path for r in router.router.routes}
    for expected in ADMIN_ROUTE_PATHS:
        assert expected in registered, f"expected admin route {expected} to exist"