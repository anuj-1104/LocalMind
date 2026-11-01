import json
from typing import Any, Dict
from fastapi.responses import StreamingResponse


SSE_HEADERS = {
    "Cache-Control": "no-cache, no-transform",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
}


def format_sse(event: str, data: Dict[str, Any]) -> str:
    """
    Format a Server-Sent Event (SSE) frame.
    
    Format:
        event: <event_name>
        data: <json_string>
        
    """
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def error_stream(detail: str) -> StreamingResponse:
    """
    Return a StreamingResponse yielding a single error SSE event.
    """
    def gen():
        yield format_sse("error", {"detail": detail})
    return StreamingResponse(gen(), media_type="text/event-stream", headers=SSE_HEADERS)
