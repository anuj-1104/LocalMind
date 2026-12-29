import os
import sys
import time
import json
import uuid
import requests

BASE_URL = "http://127.0.0.1:8000"
PDF_PATH = os.path.abspath("sample_docs/LocalMind_Architecture_Spec.pdf")


def log(msg):
    print(f"[E2E TEST] {msg}", flush=True)


def run_e2e_live_test():
    log(f"Targeting server: {BASE_URL}")
    log(f"Using document: {PDF_PATH} (Size: {os.path.getsize(PDF_PATH)} bytes)")

    # 1. Register test user
    uid = uuid.uuid4().hex[:8]
    email = f"e2e_qa_{uid}@localmind.ai"
    password = "LiveTestPassword123!"
    log(f"Step 1: Registering user {email}...")

    r = requests.post(
        f"{BASE_URL}/api/auth/register",
        json={"name": "Live QA Tester", "email": email, "password": password},
        timeout=10,
    )
    assert r.status_code == 200, f"Registration failed: {r.text}"
    auth_data = r.json()["data"]
    token = auth_data["access_token"]
    user_id = auth_data["user"]["id"]
    headers = {"Authorization": f"Bearer {token}"}
    log("User registered successfully.")

    # 2. Create Workspace
    log("Step 2: Creating workspace 'Architecture & Security'...")
    r = requests.post(
        f"{BASE_URL}/api/workspaces",
        headers=headers,
        json={"name": "Architecture & Security", "description": "Workspace for system specs"},
        timeout=10,
    )
    assert r.status_code == 200, f"Workspace creation failed: {r.text}"
    ws_id = r.json()["data"]["id"]
    log(f"Workspace created: {ws_id}")

    # 3. Upload document
    log(f"Step 3: Uploading document {os.path.basename(PDF_PATH)} to workspace {ws_id}...")
    with open(PDF_PATH, "rb") as f:
        files = {"file": (os.path.basename(PDF_PATH), f, "application/pdf")}
        data = {"workspace_id": ws_id}
        r = requests.post(
            f"{BASE_URL}/api/documents/upload",
            headers=headers,
            files=files,
            data=data,
            timeout=30,
        )
    assert r.status_code == 200, f"Upload failed: {r.text}"
    doc_id = r.json()["data"]["id"]
    log(f"Document uploaded: {doc_id}. Status: {r.json()['data']['status']}")

    # 4. Poll document status until ready
    log("Step 4: Polling document until processing is ready...")
    start_time = time.time()
    ready = False
    doc_info = None
    for attempt in range(30):
        time.sleep(1.0)
        r = requests.get(f"{BASE_URL}/api/documents/{doc_id}", headers=headers, timeout=10)
        assert r.status_code == 200, f"Failed to get doc: {r.text}"
        doc_info = r.json()["data"]
        status = doc_info.get("status")
        total_chunks = doc_info.get("total_chunks", 0)
        log(f"Poll #{attempt+1}: status={status}, total_chunks={total_chunks}")
        if status == "ready":
            ready = True
            break
        elif status == "failed":
            raise RuntimeError(f"Document processing failed: {doc_info}")

    assert ready, f"Document did not become ready in time: {doc_info}"
    elapsed = round(time.time() - start_time, 2)
    log(f"Document ready in {elapsed}s with {doc_info.get('total_chunks')} chunks.")

    # 5. Inspect indexed chunks
    r = requests.get(f"{BASE_URL}/api/documents/{doc_id}/chunks", headers=headers, timeout=10)
    assert r.status_code == 200
    chunks = r.json()["data"]
    log(f"Retrieved {len(chunks)} indexed chunks from vector store.")
    for idx, c in enumerate(chunks[:3]):
        snippet = c.get("text", "")[:120].replace("\n", " ")
        log(f"Chunk [{idx}]: {snippet}...")

    # 6. Ask grounded queries
    queries = [
        {
            "category": "Architecture & Vector Engine",
            "question": "What is the vector dimension and similarity metric used in FAISS?",
            "expected_keywords": ["384", "cosine", "inner product"],
            "allow_abstain": False,
        },
        {
            "category": "Security Specification",
            "question": "What happens upon logout to the access token unique identifier?",
            "expected_keywords": ["jti", "revoked", "sqlite", "401"],
            "allow_abstain": False,
        },
        {
            "category": "Hardware & Benchmarks",
            "question": "What is the average vector search latency and total memory footprint at peak load?",
            "expected_keywords": ["14.2", "840", "mb", "millisecond"],
            "allow_abstain": False,
        },
        {
            "category": "Out-of-Scope (Should Abstain)",
            "question": "What was the annual net revenue of Microsoft Corporation in fiscal year 2024?",
            "expected_keywords": ["not found", "not mention", "cannot find", "does not contain", "no information"],
            "allow_abstain": True,
        },
    ]

    log("\n" + "=" * 60)
    log("RUNNING LIVE GROUNDED QA EVALUATION")
    log("=" * 60)

    results = []
    for q_idx, q_item in enumerate(queries, 1):
        question = q_item["question"]
        log(f"\n--- Question {q_idx} [{q_item['category']}] ---")
        log(f"Question: {question}")

        t0 = time.time()
        # Call document ask endpoint
        r = requests.post(
            f"{BASE_URL}/api/documents/{doc_id}/ask",
            headers=headers,
            json={"question": question, "stream": False},
            timeout=60,
        )
        latency = round(time.time() - t0, 2)
        assert r.status_code == 200, f"Query failed: {r.text}"

        res_data = r.json()
        answer = res_data.get("answer") or (res_data.get("data", {}) or {}).get("answer", "")
        sources = res_data.get("sources") or (res_data.get("data", {}) or {}).get("sources", [])

        log(f"Latency: {latency}s")
        log(f"Answer: {answer}")
        log(f"Sources retrieved: {len(sources)}")
        for s in sources[:2]:
            text_preview = s.get("text", "")[:100].replace("\n", " ")
            log(f"  Source chunk (score={s.get('score', 0)}): {text_preview}...")

        # Evaluate response relevance
        ans_lower = answer.lower()
        matched_keywords = [kw for kw in q_item["expected_keywords"] if kw in ans_lower]
        passed = len(matched_keywords) > 0
        log(f"Matched expected signals: {matched_keywords} -> PASS={passed}")

        results.append({
            "question": question,
            "category": q_item["category"],
            "answer": answer,
            "latency": latency,
            "passed": passed,
            "matched_signals": matched_keywords,
            "sources_count": len(sources),
        })

    # 7. Test Streaming Chat on Workspace
    log("\n--- Testing Streaming Chat on Workspace ---")
    stream_question = "Summarize the three main chapters in this document in bullet points."
    log(f"Stream Question: {stream_question}")
    t0 = time.time()
    stream_url = f"{BASE_URL}/api/stream/workspaces/{ws_id}"
    with requests.post(
        stream_url,
        headers=headers,
        json={"question": stream_question},
        stream=True,
        timeout=60,
    ) as s_res:
        assert s_res.status_code == 200
        full_stream_text = []
        for line in s_res.iter_lines():
            if line:
                decoded = line.decode("utf-8")
                if decoded.startswith("data: "):
                    full_stream_text.append(decoded[6:])
    stream_time = round(time.time() - t0, 2)
    stream_answer = "".join(full_stream_text).strip()
    log(f"Stream completed in {stream_time}s.")
    log(f"Streamed tokens length: {len(stream_answer)} characters.")
    log(f"Stream sample output:\n{stream_answer[:250]}...")

    # 8. Test Logout Revocation
    log("\n--- Testing Logout & Token Revocation ---")
    r_logout = requests.post(f"{BASE_URL}/api/auth/logout", headers=headers)
    assert r_logout.status_code == 200
    log("Logged out successfully.")

    # Subsequent access must be rejected
    r_me = requests.get(f"{BASE_URL}/api/auth/me", headers=headers)
    assert r_me.status_code == 401
    log(f"Post-logout verification: {r_me.status_code} {r_me.json().get('message')} (Revocation Verified)")

    # Summary
    log("\n" + "=" * 60)
    log("E2E LIVE TEST REPORT SUMMARY")
    log("=" * 60)
    passed_count = sum(1 for r in results if r["passed"])
    log(f"Total questions: {len(results)}")
    log(f"Passed questions: {passed_count}/{len(results)} ({round(passed_count/len(results)*100, 1)}%)")
    log(f"Streaming: OK ({stream_time}s)")
    log(f"Logout Token Revocation: OK")

    return results


if __name__ == "__main__":
    try:
        run_e2e_live_test()
        sys.exit(0)
    except Exception as e:
        print(f"\n[ERROR] E2E Live Test Failed: {e}", file=sys.stderr)
        import traceback
        traceback.print_exc()
        sys.exit(1)
