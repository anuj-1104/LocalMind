"""E2E smoke test for the LocalMind AI backend (workspaces + RAG)."""
import json
import os
import sys
import time
import urllib.request
import urllib.error

BASE = os.getenv("TEST_BASE", "http://127.0.0.1:8000")
TOKEN = None


def call(method, path, body=None):
    url = BASE + path
    headers = {}
    data = None
    if TOKEN is not None:
        headers["Authorization"] = f"Bearer {TOKEN}"
    if body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=300) as resp:
            return resp.status, json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode())


def banner(t):
    print("\n" + "=" * 70)
    print("::", t)
    print("=" * 70)


ok = fail = 0


def check(name, cond, detail=""):
    global ok, fail
    if cond:
        ok += 1
        print(f"  [PASS] {name}")
    else:
        fail += 1
        print(f"  [FAIL] {name}  {detail}")


def upload_to_workspace(filename, content, ws_id):
    global TOKEN
    fpath = os.path.join(os.path.dirname(__file__), filename)
    with open(fpath, "w", encoding="utf-8") as fh:
        fh.write(content)
    raw = open(fpath, "rb").read()
    boundary = "----testboundary"
    form = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="workspace_id"\r\n\r\n{ws_id}\r\n'
        f'--{boundary}\r\n'
        f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'
        "Content-Type: text/plain\r\n\r\n"
    ).encode() + raw + f"\r\n--{boundary}--\r\n".encode()
    url = BASE + "/api/documents/upload"
    headers = {"Authorization": f"Bearer {TOKEN}", "Content-Type": f"multipart/form-data; boundary={boundary}"}
    req = urllib.request.Request(url, data=form, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=360) as resp:
            status, r = resp.status, json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        status, r = e.code, json.loads(e.read().decode())
    return status, r
if __name__ == "__main__":
    email = f"e2e_{int(time.time())}@test.ai"

    banner("1. Register")
    s, r = call("POST", "/api/auth/register", {"name": "E2E", "email": email, "password": "secret123"})
    check("register", s == 200 and r.get("success"), str(r))
    TOKEN = r["data"]["access_token"]

    banner("2. Create workspace")
    s, r = call("POST", "/api/workspaces", {"name": "My Notebook", "description": "test workspace"})
    check("create workspace", s == 200 and r.get("success"), str(r))
    ws_id = r["data"]["id"]

    banner("3. List workspaces")
    s, r = call("GET", "/api/workspaces")
    check("list workspaces", s == 200 and any(w["id"] == ws_id for w in r["data"]), str(r))

    banner("4. Upload two docs into workspace")
    doc_ids = []
    contents = [
        (
            "react_notes.txt",
            "React is a JavaScript library for building user interfaces. "
            "It is maintained by Meta. React uses components that are "
            "functions returning JSX. State is managed with hooks like "
            "useState and useEffect.",
        ),
        (
            "ml_notes.txt",
            "Machine learning is a subset of artificial intelligence. "
            "Supervised learning uses labeled data and training examples. "
            "The loss function measures model error during training. "
            "Gradient descent minimizes the loss.",
        ),
    ]
    for filename, content in contents:
        status, r = upload_to_workspace(filename, content, ws_id)
        check(f"upload {filename}", status == 200 and r.get("success"), str(r))
        doc_id = r["data"]["id"]
        check(f"upload -> workspace attached ({filename})", r["data"].get("workspace_id") == ws_id, str(r))
        doc_ids.append(doc_id)

    # Wait briefly for background processing/indexing to finish
    for did in doc_ids:
        for _ in range(40):
            _, dinfo = call("GET", f"/api/documents/{did}")
            if dinfo.get("data", {}).get("status") == "ready":
                break
            time.sleep(0.5)

    banner("5. Workspace documents list")
    s, r = call("GET", f"/api/workspaces/{ws_id}/documents")
    check("documents in ws", s == 200 and len(r["data"]) == 2, str(r))

    banner("6. Ask workspace (answer should be RAG across both docs)")
    s, r = call("POST", f"/api/workspaces/{ws_id}/ask", {"question": "What is React?"})
    check("ask ws", s == 200 and r.get("success"), str(r)[:300])
    if s == 200:
        ans = r["data"]["answer"].lower()
        check(
            "answer mentions React content",
            any(k in ans for k in ("javascript", "component", "jsx", "library", "react")),
            r["data"]["answer"][:300],
        )
        check("has sources", isinstance(r["data"]["sources"], list), str(r["data"]["sources"])[:200])

    banner("7. Ask nothing-found (should return honest not-found or summary fallback)")
    s, r = call("POST", f"/api/workspaces/{ws_id}/ask", {"question": "What is the color of the sky on Jupiter?"})
    check("no-answer fallback", s == 200 and ("not found" in r.get("data", {}).get("answer", "").lower() or r.get("data", {}).get("summarized") is True), str(r)[:300])

    banner("8. Workspace summarize route")
    s, r = call("POST", f"/api/workspaces/{ws_id}/summarize", {})
    check("workspace summarize", s == 200 and r.get("success") and len(r["data"]["answer"]) > 0, str(r)[:300])

    banner("9. Document ask (summarize)")
    s, r = call("POST", f"/api/documents/{doc_ids[0]}/ask", {"question": "summarize this document"})
    check("doc summarize", s == 200 and r["data"].get("summarized") is True, str(r)[:300])

    banner("10. Chat with workspace (RAG-scoped)")
    s, r = call("POST", "/api/chat/message", {"message": "What did the machine learning notes say?", "workspace_id": ws_id})
    check("chat uses_rag", s == 200 and r["data"].get("uses_rag") is True, str(r)[:300])
    if s == 200:
        _sid = r["data"]["session_id"]
        s, r = call(
            "POST",
            "/api/chat/message",
            {"message": "and give me a follow-up", "session_id": _sid, "workspace_id": ws_id},
        )
        check("chat follow-up", s == 200, str(r)[:200])

    banner("11. Rename workspace")
    s, r = call("PUT", f"/api/workspaces/{ws_id}", {"name": "Renamed Notebook"})
    check("rename ws", s == 200 and r["data"]["name"] == "Renamed Notebook", str(r))

    banner("12. Remove one doc from workspace")
    s, r = call("DELETE", f"/api/workspaces/{ws_id}/documents/{doc_ids[1]}")
    check("remove doc from ws", s == 200 and r.get("success"), str(r))

    banner("13. Delete workspace (docs kept)")
    s, r = call("DELETE", f"/api/workspaces/{ws_id}")
    check("delete ws", s == 200 and r.get("success"), str(r))
    s, r = call("GET", "/api/documents")
    check("docs still exist after ws delete", s == 200 and len(r["data"]) >= 2, str(r))

    print("\n" + "=" * 70)
    print(f"RESULT: {ok} passed, {fail} failed")
    sys.exit(1 if fail else 0)