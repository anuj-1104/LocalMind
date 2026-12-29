# -*- coding: utf-8 -*-
"""Targeted test for Admin endpoints (with admin role) and Study Guide with 90s timeout"""
import json, sys, os, random, string
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import urllib.request, urllib.error
from database import get_db

sys.stdout.reconfigure(encoding='utf-8') if hasattr(sys.stdout, 'reconfigure') else None

BASE = "http://127.0.0.1:8000"

rand = ''.join(random.choices(string.ascii_lowercase, k=6))
ADMIN_EMAIL = f"admin_{rand}@localmind.ai"
PASS = "Admin@123456"

# 1. Register user
req = urllib.request.Request(f"{BASE}/api/auth/register",
    data=json.dumps({"name": "Admin Tester", "email": ADMIN_EMAIL, "password": PASS}).encode(),
    headers={"Content-Type": "application/json"}, method="POST")
with urllib.request.urlopen(req) as resp:
    data = json.loads(resp.read().decode())
    user_id = data["data"]["user"]["id"]
    token = data["data"]["access_token"]
    print(f"[PASS] Registered admin test user: {user_id}")

# 2. Elevate to admin role in SQLite database directly
db = get_db()
db.users.update_one({"email": ADMIN_EMAIL}, {"$set": {"role": "admin", "is_admin": True}})
print("[PASS] Elevated user to admin role in database")

# 3. Test Admin endpoints with the admin token
headers = {"Authorization": f"Bearer {token}", "Accept": "application/json"}

for ep in ["/api/admin/stats", "/api/admin/diagnostics", "/api/admin/dashboard", "/api/models"]:
    rq = urllib.request.Request(f"{BASE}{ep}", headers=headers, method="GET")
    with urllib.request.urlopen(rq, timeout=15) as resp:
        res = json.loads(resp.read().decode())
        print(f"[PASS] [200] {ep} -> success={res.get('success', True)}")

# 4. Ingest sample doc and test study-guide with 90s timeout
# Create workspace
rq_ws = urllib.request.Request(f"{BASE}/api/workspaces",
    data=json.dumps({"name": "Admin Vault"}).encode(),
    headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"}, method="POST")
with urllib.request.urlopen(rq_ws) as r:
    ws_id = json.loads(r.read().decode())["data"]["id"]

# Upload minimal doc
boundary = "----Bnd123"
body = (
    f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"notes.txt\"\r\n"
    f"Content-Type: text/plain\r\n\r\n"
    f"Quantum computing utilizes qubits that exhibit superposition and entanglement. "
    f"Shor's algorithm achieves polynomial time factoring of large integers, providing an exponential speedup.\r\n"
    f"--{boundary}--\r\n"
).encode()
rq_up = urllib.request.Request(f"{BASE}/api/documents/upload?workspace_id={ws_id}",
    data=body,
    headers={"Content-Type": f"multipart/form-data; boundary={boundary}", "Authorization": f"Bearer {token}"},
    method="POST")
with urllib.request.urlopen(rq_up) as r:
    up_data = json.loads(r.read().decode()).get("data", {})
    doc_id = up_data.get("document_id") or up_data.get("id") or up_data.get("_id")
    print(f"[PASS] Document uploaded: {doc_id}")

# Wait for indexing to complete
import time
for _ in range(25):
    st_req = urllib.request.Request(f"{BASE}/api/documents/{doc_id}/status", headers=headers, method="GET")
    with urllib.request.urlopen(st_req) as st_r:
        st_data = json.loads(st_r.read().decode()).get("data", {})
        if st_data.get("status") == "ready":
            break
    time.sleep(0.4)

# Call study-guide with 90s timeout
print("Generating study guide via local Ollama (timeout=90s)...")
rq_sg = urllib.request.Request(f"{BASE}/api/documents/{doc_id}/study-guide",
    data=json.dumps({}).encode(),
    headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"},
    method="POST")
with urllib.request.urlopen(rq_sg, timeout=90) as r:
    sg = json.loads(r.read().decode())
    print(f"[PASS] [200] POST /api/documents/{doc_id}/study-guide -> success={sg.get('success')}")

print("\nALL TARGETED VERIFICATIONS COMPLETED SUCCESSFULLY!")

# Cleanup test entities
try:
    rq_del_doc = urllib.request.Request(f"{BASE}/api/documents/{doc_id}", headers=headers, method="DELETE")
    urllib.request.urlopen(rq_del_doc, timeout=5)
    rq_del_ws = urllib.request.Request(f"{BASE}/api/workspaces/{ws_id}", headers=headers, method="DELETE")
    urllib.request.urlopen(rq_del_ws, timeout=5)
    db.users.delete_one({"email": ADMIN_EMAIL})
except Exception:
    pass
