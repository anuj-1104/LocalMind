"""Live streaming (SSE) and unified REST protocol test against running backend."""
import json
import sys
import time
import urllib.request
import urllib.error

BASE = "http://127.0.0.1:8000"
TOKEN = None


def call(method, path, body=None):
    headers = {}
    data = None
    if TOKEN is not None:
        headers["Authorization"] = f"Bearer {TOKEN}"
    if body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(BASE + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=600) as resp:
            return resp.status, json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode())


def stream(method, path, body):
    headers = {"Content-Type": "application/json"}
    if TOKEN is not None:
        headers["Authorization"] = f"Bearer {TOKEN}"
    req = urllib.request.Request(
        BASE + path, data=json.dumps(body).encode(), headers=headers, method=method
    )
    try:
        resp = urllib.request.urlopen(req, timeout=600)
    except urllib.error.HTTPError as e:
        return e.code, [{"event": "error", "data": {"detail": e.read().decode()[:200]}}]

    events = []
    current = {"event": None, "data_lines": []}
    for raw in resp:
        line = raw.decode("utf-8", errors="ignore").strip()
        if not line:
            if current["event"]:
                payload = "\n".join(current["data_lines"])
                try:
                    data = json.loads(payload)
                except Exception:
                    data = {"raw": payload}
                events.append({"event": current["event"], "data": data})
                current = {"event": None, "data_lines": []}
            continue
        if line.startswith("event:"):
            current["event"] = line[6:].strip()
        elif line.startswith("data:"):
            current["data_lines"].append(line[5:].strip())
    if current["event"]:
        try:
            data = json.loads("\n".join(current["data_lines"]))
        except Exception:
            data = {"raw": "\n".join(current["data_lines"])}
        events.append({"event": current["event"], "data": data})
    return 200, events


ok = fail = 0


def check(name, cond, detail=""):
    global ok, fail
    if cond:
        ok += 1
        print(f"  [PASS] {name}")
    else:
        fail += 1
        print(f"  [FAIL] {name}  {detail}")


if __name__ == "__main__":
    email = f"stream_{int(time.time())}@test.ai"
    s, r = call("POST", "/api/auth/register", {"name": "Stream", "email": email, "password": "secret123"})
    check("register", s == 200, str(r))
    TOKEN = r["data"]["access_token"]

    s, r = call("POST", "/api/workspaces", {"name": "Stream WS"})
    check("create ws", s == 200, str(r))
    ws_id = r["data"]["id"]

    content = "Quantum computing uses qubits that can be in superposition. Entanglement links qubits. Shor's algorithm factors large numbers in polynomial time. " * 20
    boundary = "abc123456"
    form = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="workspace_id"\r\n\r\n{ws_id}\r\n'
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="qc.txt"\r\n'
        "Content-Type: text/plain\r\n\r\n"
    ).encode() + content.encode() + f"\r\n--{boundary}--\r\n".encode()
    req = urllib.request.Request(
        BASE + "/api/documents/upload",
        data=form,
        headers={"Authorization": f"Bearer {TOKEN}", "Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    try:
        resp = urllib.request.urlopen(req, timeout=600)
        up = json.loads(resp.read().decode())
        check("upload", up.get("success"), str(up))
        doc_id = up["data"]["id"]
    except Exception as e:
        print("upload error:", e)
        sys.exit(1)

    time.sleep(2)  # Allow background chunking and embedding to complete

    print("\n--- TEST 1: Unified Chat Endpoint (/api/chat) ---")
    # 1A. Unified chat: stream=True
    s, events = stream("POST", "/api/chat", {"message": "Hello, tell me what you are in one sentence", "stream": True})
    deltas = [e["data"]["text"] for e in events if e["event"] == "delta"]
    errs = [e for e in events if e["event"] == "error"]
    done = [e for e in events if e["event"] == "done"]
    text = "".join(deltas)
    check("1A. Unified chat stream=True deltas", len(deltas) > 0, f"{len(deltas)} deltas")
    check("1A. Unified chat stream=True done event", len(done) == 1, str(events)[:200])
    check("1A. Unified chat stream=True no error", len(errs) == 0, str(errs)[:200])
    check("1A. Unified chat stream=True non-empty", len(text) > 10, text[:100])

    # 1B. Unified chat: stream=False (JSON)
    s, r = call("POST", "/api/chat", {"message": "What is 2 + 2 in one digit?", "stream": False})
    check("1B. Unified chat stream=False status 200", s == 200, str(r))
    check("1B. Unified chat stream=False JSON data", "response" in r.get("data", {}), str(r))

    print("\n--- TEST 2: Unified Document Ask Endpoint (/api/documents/{id}/ask) ---")
    # 2A. Unified doc ask: stream=True
    s, events = stream("POST", f"/api/documents/{doc_id}/ask", {"question": "What is a qubit?", "stream": True})
    deltas = [e["data"]["text"] for e in events if e["event"] == "delta"]
    errs = [e for e in events if e["event"] == "error"]
    srcs = [e["data"]["sources"] for e in events if e["event"] == "sources"]
    text = "".join(deltas)
    check("2A. Unified doc ask stream=True deltas", len(deltas) > 0, f"{len(deltas)} deltas")
    check("2A. Unified doc ask stream=True no error", len(errs) == 0, str(errs)[:300])
    check("2A. Unified doc ask stream=True sources", len(srcs) == 1, str(srcs)[:200])

    # 2B. Unified doc ask: stream=False (JSON)
    s, r = call("POST", f"/api/documents/{doc_id}/ask", {"question": "What is a qubit?", "stream": False})
    check("2B. Unified doc ask stream=False status 200", s == 200, str(r))
    check("2B. Unified doc ask stream=False JSON answer", "answer" in r.get("data", {}), str(r))

    print("\n--- TEST 3: Unified Workspace Ask Endpoint (/api/workspaces/{id}/ask) ---")
    # 3A. Unified ws ask: stream=True
    s, events = stream("POST", f"/api/workspaces/{ws_id}/ask", {"question": "What is Shor's algorithm used for?", "stream": True})
    deltas = [e["data"]["text"] for e in events if e["event"] == "delta"]
    errs = [e for e in events if e["event"] == "error"]
    text = "".join(deltas)
    check("3A. Unified ws ask stream=True deltas", len(deltas) > 0, f"{len(deltas)} deltas")
    check("3A. Unified ws ask stream=True no error", len(errs) == 0, str(errs)[:300])
    check("3A. Unified ws ask stream=True accuracy", "factor" in text.lower() or "quantum" in text.lower(), text[:200])

    # 3B. Unified ws ask: stream=False (JSON)
    s, r = call("POST", f"/api/workspaces/{ws_id}/ask", {"question": "What is Shor's algorithm used for?", "stream": False})
    check("3B. Unified ws ask stream=False status 200", s == 200, str(r))
    check("3B. Unified ws ask stream=False JSON answer", "answer" in r.get("data", {}), str(r))

    print("\n--- TEST 4: Unified Workspace Summarize Endpoint (/api/workspaces/{id}/summarize) ---")
    # 4A. Unified ws summarize: stream=True
    s, events = stream("POST", f"/api/workspaces/{ws_id}/summarize", {"document_ids": [doc_id], "stream": True})
    deltas = [e["data"]["text"] for e in events if e["event"] == "delta"]
    check("4A. Unified ws summarize stream=True deltas", len(deltas) > 0, f"{len(deltas)} deltas")

    # 4B. Unified ws summarize: stream=False (JSON)
    s, r = call("POST", f"/api/workspaces/{ws_id}/summarize", {"document_ids": [doc_id], "stream": False})
    check("4B. Unified ws summarize stream=False status 200", s == 200, str(r))
    check("4B. Unified ws summarize stream=False JSON answer", "answer" in r.get("data", {}), str(r))

    print("\n--- TEST 5: Legacy Backward-Compatibility Adapter (/api/stream/*) ---")
    # 5A. Legacy stream chat
    s, events = stream("POST", "/api/stream/chat", {"message": "Hello from legacy client"})
    deltas = [e["data"]["text"] for e in events if e["event"] == "delta"]
    check("5A. Legacy /api/stream/chat deltas", len(deltas) > 0, f"{len(deltas)} deltas")

    # 5B. Legacy stream doc
    s, events = stream("POST", f"/api/stream/documents/{doc_id}", {"question": "What is superposition?"})
    deltas = [e["data"]["text"] for e in events if e["event"] == "delta"]
    check("5B. Legacy /api/stream/documents/{id} deltas", len(deltas) > 0, f"{len(deltas)} deltas")

    # 5C. Legacy stream workspace
    s, events = stream("POST", f"/api/stream/workspaces/{ws_id}", {"question": "What is superposition?"})
    deltas = [e["data"]["text"] for e in events if e["event"] == "delta"]
    check("5C. Legacy /api/stream/workspaces/{id} deltas", len(deltas) > 0, f"{len(deltas)} deltas")

    # 5D. Legacy stream summarize
    s, events = stream("POST", "/api/stream/summarize", {"document_ids": [doc_id]})
    deltas = [e["data"]["text"] for e in events if e["event"] == "delta"]
    check("5D. Legacy /api/stream/summarize deltas", len(deltas) > 0, f"{len(deltas)} deltas")

    print(f"\n=======================================================")
    print(f"FINAL RESULT: {ok} passed, {fail} failed")
    print(f"=======================================================")
    sys.exit(1 if fail else 0)