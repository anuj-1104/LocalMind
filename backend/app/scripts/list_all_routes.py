import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from main import app
from fastapi.routing import APIRoute
from starlette.routing import Route, Mount

def get_routes(route_list, prefix=""):
    result = []
    for r in route_list:
        if isinstance(r, APIRoute):
            methods = [m for m in r.methods if m not in ("HEAD", "OPTIONS")]
            result.append({
                "method": "/".join(sorted(methods)),
                "path": prefix + r.path,
                "endpoint": r.endpoint.__name__,
                "module": r.endpoint.__module__,
                "summary": r.summary or "",
                "include_in_schema": getattr(r, "include_in_schema", True),
            })
        elif hasattr(r, "included_router"):
            p = prefix + getattr(getattr(r, "include_context", None), "prefix", "")
            result.extend(get_routes(r.included_router.routes, prefix=p))
        elif hasattr(r, "original_router"):
            p = prefix + getattr(getattr(r, "include_context", None), "prefix", "")
            result.extend(get_routes(r.original_router.routes, prefix=p))
        elif isinstance(r, Mount):
            result.extend(get_routes(r.routes, prefix=prefix + r.path))
        elif hasattr(r, "routes"):
            result.extend(get_routes(r.routes, prefix=prefix))
    return result

routes = get_routes(app.routes)
print(f"Total API Routes: {len(routes)}\n")
for r in sorted(routes, key=lambda x: (x["path"], x["method"])):
    schema_flag = "" if r["include_in_schema"] else " [HIDDEN_SCHEMA]"
    print(f"{r['method']:<7} {r['path']:<45} {r['module']}.{r['endpoint']}{schema_flag}")
