import requests
import json
import time

login_res = requests.post(
    "http://127.0.0.1:8000/api/auth/login",
    json={"email": "test_user@localmind.ai", "password": "TestPassword123!"},
    timeout=10
)
token = login_res.json()["data"]["access_token"]
headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}

print("=== 1. TEST /api/chat/sessions ===")
sessions_res = requests.get("http://127.0.0.1:8000/api/chat/sessions", headers=headers, timeout=10)
print(f"Status: {sessions_res.status_code}")
sessions_data = sessions_res.json()
print(f"Sessions count: {len(sessions_data.get('data', []))}")
if sessions_data.get('data'):
    first_session = sessions_data['data'][0]
    session_id = first_session.get('id') or first_session.get('_id') or first_session.get('session_id')
    print(f"First session ID: {session_id}")

    print("\n=== 2. TEST /api/chat/history/{session_id} ===")
    hist_res = requests.get(f"http://127.0.0.1:8000/api/chat/history/{session_id}", headers=headers, timeout=10)
    print(f"History Status: {hist_res.status_code}")
    print(f"Messages count: {len(hist_res.json().get('data', []))}")

print("\n=== 3. TEST /api/search ===")
search_res = requests.post(
    "http://127.0.0.1:8000/api/search",
    headers=headers,
    json={"query": "privacy architecture", "limit": 5},
    timeout=15
)
print(f"Search Status: {search_res.status_code}")
print(f"Search Results: {json.dumps(search_res.json(), indent=2)[:300]}...")

print("\n=== 4. TEST /api/workspaces ===")
ws_res = requests.get("http://127.0.0.1:8000/api/workspaces", headers=headers, timeout=10)
print(f"Workspaces Status: {ws_res.status_code}")
ws_list = ws_res.json().get('data', [])
print(f"Workspaces count: {len(ws_list)}")

print("\n=== 5. TEST /api/documents ===")
doc_res = requests.get("http://127.0.0.1:8000/api/documents", headers=headers, timeout=10)
print(f"Documents Status: {doc_res.status_code}")
doc_list = doc_res.json().get('data', [])
print(f"Documents count: {len(doc_list)}")

