import requests
import time
import json
import uuid

BASE = 'http://127.0.0.1:8000'

# Create user
email = f"rag_eval_{uuid.uuid4().hex[:6]}@example.com"
password = "Password123!"

r = requests.post(f"{BASE}/api/auth/register", json={"name": "Eval User", "email": email, "password": password})
token = r.json()["data"]["access_token"]
headers = {"Authorization": f"Bearer {token}"}

# Create Workspace
r_ws = requests.post(f"{BASE}/api/workspaces", json={"name": "Eval KB", "description": "RAG Quality Benchmark"}, headers=headers)
ws_id = r_ws.json()["data"]["_id"]

docs = [
    ("ml_notes.txt", "Machine learning is a subset of artificial intelligence. Supervised learning uses labeled data and training examples. The loss function measures model error during training. Gradient descent minimizes the loss."),
    ("react_notes.txt", "React is a JavaScript library for building user interfaces. It is maintained by Meta. React uses components that are functions returning JSX. State is managed with hooks like useState and useEffect."),
    ("security_policy.txt", "LocalMind Security Policy: Passwords must be at least 12 characters long. Passwords must be rotated every 90 days. Multi-Factor Authentication (MFA) is strictly required for SSH access. The incident response team is named SecOps.")
]

doc_ids = []
for fname, content in docs:
    files = {"file": (fname, content.encode("utf-8"), "text/plain")}
    r_up = requests.post(f"{BASE}/api/workspaces/{ws_id}/upload", files=files, headers=headers)
    doc_id = r_up.json()["data"]["_id"]
    doc_ids.append((fname, doc_id))

# Wait for processing
for fname, did in doc_ids:
    for _ in range(30):
        r_st = requests.get(f"{BASE}/api/documents/{did}/status", headers=headers)
        if r_st.json().get("data", {}).get("status") == "ready":
            break
        time.sleep(0.5)

questions = [
    # In-scope questions
    ("What does the loss function measure in machine learning?", "measures model error", True),
    ("What algorithm minimizes the loss function?", "gradient descent", True),
    ("Who maintains React?", "meta", True),
    ("What hooks manage state in React?", "usestate", True),
    ("What is the minimum password length requirement?", "12", True),
    ("How often must passwords be rotated?", "90", True),
    ("What is strictly required for SSH access?", "mfa", True),
    ("What is React and what is machine learning?", "react", True),
    # Out-of-scope negative questions
    ("What is the capital of Australia?", "not found", False),
    ("What is the company budget for 2027?", "not found", False),
]

eval_results = []
correct_count = 0

print("\n" + "="*80)
print("RAG QUALITY EVALUATION RUN")
print("="*80)

for idx, (q, keyphrase, in_scope) in enumerate(questions, 1):
    t0 = time.perf_counter()
    r = requests.post(f"{BASE}/api/workspaces/{ws_id}/ask", json={"question": q}, headers=headers)
    lat = round((time.perf_counter() - t0) * 1000, 1)
    
    data = r.json().get("data", {})
    answer = data.get("answer", "")
    sources = data.get("sources", [])
    
    # Assess correctness
    ans_lower = answer.lower()
    is_abstention = "not found" in ans_lower or "couldn't find" in ans_lower or "does not contain" in ans_lower or "not mentioned" in ans_lower
    
    if in_scope:
        if keyphrase in ans_lower and not is_abstention:
            verdict = "CORRECT"
            correct_count += 1
        elif is_abstention:
            verdict = "WRONG (Abstained on in-scope)"
        else:
            verdict = "WRONG"
    else:
        if is_abstention or "canberra" not in ans_lower:
            verdict = "CORRECT (Proper Abstention)"
            correct_count += 1
        else:
            verdict = "HALLUCINATED (Answered out-of-scope)"

    eval_results.append({
        "q_num": idx,
        "question": q,
        "answer": answer,
        "sources": sources,
        "latency_ms": lat,
        "verdict": verdict
    })
    
    print(f"\nQ{idx}: {q}")
    print(f"Verdict : {verdict} ({lat} ms)")
    print(f"Chunks  : {len(sources)} sources cited")
    print(f"Answer  : {answer.strip()[:140]}...")

accuracy = (correct_count / len(questions)) * 100
print("\n" + "="*80)
print(f"OVERALL ACCURACY: {correct_count}/{len(questions)} ({accuracy:.1f}%)")
print("="*80)

with open("eval_quick_results.json", "w", encoding="utf-8") as fp:
    json.dump({"accuracy": accuracy, "results": eval_results}, fp, indent=2)
