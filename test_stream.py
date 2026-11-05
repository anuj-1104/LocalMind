import requests
import json
import time

try:
    login_res = requests.post(
        "http://127.0.0.1:8000/api/auth/login",
        json={"email": "test_user@localmind.ai", "password": "TestPassword123!"},
        timeout=10
    )
    data = login_res.json()
    token = data["data"]["access_token"]
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}

    chat_payload = {
        "message": "Explain private local AI in 5 words.",
        "stream": True
    }

    start_time = time.time()
    print("Connecting SSE stream to http://127.0.0.1:8000/api/chat/message...")
    res = requests.post(
        "http://127.0.0.1:8000/api/chat/message",
        json=chat_payload,
        headers=headers,
        stream=True,
        timeout=60
    )
    print(f"HTTP Status: {res.status_code}, Content-Type: {res.headers.get('content-type')}")

    tokens_received = []
    first_token_time = None

    for line in res.iter_lines():
        if line:
            decoded = line.decode('utf-8')
            if decoded.startswith("data: "):
                content = decoded[6:]
                if content == "[DONE]":
                    print("\n[STREAM COMPLETE: [DONE]]")
                    break
                try:
                    chunk = json.loads(content)
                    token_text = chunk.get("token") or chunk.get("chunk") or chunk.get("answer") or chunk.get("text") or ""
                    if token_text and first_token_time is None:
                        first_token_time = round(time.time() - start_time, 2)
                    tokens_received.append(token_text)
                    print(token_text, end="", flush=True)
                except Exception:
                    tokens_received.append(content)
                    print(content, end="", flush=True)

    total_time = round(time.time() - start_time, 2)
    print(f"\nTime to First Token (TTFT): {first_token_time}s")
    print(f"Total Stream Time: {total_time}s, Tokens: {len(tokens_received)}")
except Exception as e:
    print(f"Error during streaming test: {e}")

