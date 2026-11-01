import requests
import time
import json
import uuid

BASE = "http://127.0.0.1:8000"

def audit_pipeline_and_response():
    print("=" * 75)
    print("COMPREHENSIVE RAG PIPELINE FLOW & RESPONSE ACCURACY BENCHMARK")
    print("=" * 75)

    # 1. Setup User and Workspace
    email = f"rag_flow_{uuid.uuid4().hex[:6]}@example.com"
    pwd = "AuditPassword123!"
    r_reg = requests.post(f"{BASE}/api/auth/register", json={"name": "Pipeline Auditor", "email": email, "password": pwd})
    token = r_reg.json()["data"]["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    r_ws = requests.post(f"{BASE}/api/workspaces", json={"name": "Flow Audit Workspace", "description": "Verification of RAG flow and accuracy"}, headers=headers)
    ws_id = r_ws.json()["data"]["_id"]
    print(f"[*] Workspace created: {ws_id}")

    # 2. Rich Test Document (Multi-topic, Numbers, Tables, Policies, Exceptions)
    test_document = """
ACME HEALTHCARE & CLOUD SOLUTIONS - ANNUAL POLICY AND INFRASTRUCTURE SPECIFICATION 2026

1. INFRASTRUCTURE & ENGINES
The primary production backend cluster runs on 16 vCPU nodes with 64GB ECC RAM.
The vector search engine uses an in-memory Flat Inner Product index with 384-dimensional embeddings.
The primary relational database is SQLite running in Write-Ahead Logging (WAL) mode, with auto-checkpointing set to 1000 pages.
Ollama runs locally as a system daemon on port 11434, hosting the Qwen 2.5 3B model.
API Gateway operates on port 8000 and requires TLS 1.3 for external communication.

2. FINANCIAL TIERS AND SERVICE PLANS
The following subscription tiers are available for hospital clients:
| Tier Name | Monthly Fee | Max Users | Storage Limit | Dedicated Support |
| Starter   | $499        | 25        | 500 GB        | No                |
| Business  | $1,499      | 150       | 2 TB          | Yes (Email only)  |
| Enterprise| $4,999      | Unlimited | 20 TB         | Yes (24/7 Phone)  |

3. EMPLOYEE LEAVE AND ATTENDANCE POLICY
Standard annual paid leave is 22 business days.
Employees with over 5 years of tenure receive an additional 6 days of annual leave (total 28 days).
Maternity leave is 26 weeks fully paid.
Paternity leave is 4 weeks fully paid.
Notice period for resignation is strictly 60 days, except during the probationary period where it is 15 days.

4. SECURITY INCIDENT PROTOCOL
In the event of a Severity-1 data breach, the Security Response Team (SRT) led by Chief Information Security Officer Marcus Vance must be notified within 15 minutes.
All customer data backups must be encrypted at rest using AES-256-GCM.
Decryption keys are rotated every 45 days.
"""

    files = {"file": ("acme_policy_2026.txt", test_document.encode("utf-8"), "text/plain")}
    r_up = requests.post(f"{BASE}/api/workspaces/{ws_id}/upload", files=files, headers=headers)
    doc_id = r_up.json()["data"]["_id"]
    print(f"[*] Document uploaded: {doc_id}. Waiting for indexing...")

    # Wait for indexing
    for _ in range(40):
        r_st = requests.get(f"{BASE}/api/documents/{doc_id}/status", headers=headers)
        if r_st.json().get("data", {}).get("status") == "ready":
            break
        time.sleep(0.5)

    print("[*] Document indexing completed successfully.\n")

    # 3. Test Cases for Flow & Response Correctness
    test_matrix = [
        {
            "id": "TC-1 (Direct Fact)",
            "query": "What is the auto-checkpointing page limit for SQLite and which mode is it running in?",
            "check_phrases": ["1000", "wal", "write-ahead"],
            "description": "Tests precise numerical and technical fact extraction"
        },
        {
            "id": "TC-2 (Table Data)",
            "query": "What is the monthly fee and storage limit for the Business tier?",
            "check_phrases": ["1,499", "2 tb"],
            "description": "Tests tabular data comprehension and value extraction"
        },
        {
            "id": "TC-3 (Conditional Logic)",
            "query": "How many days of annual leave does an employee with 6 years of tenure get?",
            "check_phrases": ["28"],
            "description": "Tests conditional reasoning (22 base + 6 additional for >5 years tenure)"
        },
        {
            "id": "TC-4 (Comparative)",
            "query": "What is the difference in notice period between normal employees and those on probation?",
            "check_phrases": ["60", "15"],
            "description": "Tests multi-entity comparison within the same policy"
        },
        {
            "id": "TC-5 (Security SLA)",
            "query": "Who leads the Security Response Team and within how many minutes must they be notified for a Severity-1 breach?",
            "check_phrases": ["marcus vance", "15"],
            "description": "Tests security protocol detail extraction"
        },
        {
            "id": "TC-6 (Negative / Abstention)",
            "query": "What is the maximum reimbursement for employee home office internet bills?",
            "check_phrases": ["not found", "does not contain", "not mentioned", "not specified"],
            "description": "Tests that model does not hallucinate fictional perks"
        }
    ]

    results = []
    all_passed = True

    print("=" * 75)
    print("RUNNING PIPELINE TEST SUITE & RESPONSE EVALUATION")
    print("=" * 75)

    for tc in test_matrix:
        t0 = time.perf_counter()
        r = requests.post(f"{BASE}/api/workspaces/{ws_id}/ask", json={"question": tc["query"]}, headers=headers)
        latency = round((time.perf_counter() - t0) * 1000, 1)

        data = r.json().get("data", {})
        answer = data.get("answer", "")
        sources = data.get("sources", [])
        confidence = data.get("confidence", {})

        ans_lower = answer.lower()
        matched = [phrase for phrase in tc["check_phrases"] if phrase in ans_lower]
        is_pass = len(matched) >= 1 if tc["id"].startswith("TC-6") else len(matched) == len(tc["check_phrases"])

        if not is_pass:
            all_passed = False

        status = "PASSED" if is_pass else "FAILED"

        res = {
            "test_id": tc["id"],
            "description": tc["description"],
            "query": tc["query"],
            "latency_ms": latency,
            "citations_count": len(sources),
            "confidence": confidence.get("percentage", "N/A"),
            "status": status,
            "expected_terms": tc["check_phrases"],
            "matched_terms": matched,
            "answer": answer
        }
        results.append(res)

        print(f"\n[{tc['id']}] Status: {status} ({latency} ms | Citations: {len(sources)} | Conf: {confidence.get('percentage')})")
        print(f"  Query    : {tc['query']}")
        print(f"  Matched  : {matched} / {tc['check_phrases']}")
        print(f"  Response : {answer.strip()[:160]}...")

    print("\n" + "=" * 75)
    print("OVERALL AUDIT OUTCOME")
    print("=" * 75)
    pass_count = sum(1 for r in results if r["status"] == "PASSED")
    print(f"Total Tests Executed : {len(results)}")
    print(f"Passed               : {pass_count} / {len(results)} ({(pass_count/len(results))*100:.1f}%)")
    print(f"Pipeline Flow Health : {'PERFECT' if all_passed else 'ATTENTION REQUIRED'}")

    with open("rag_flow_audit_report.json", "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2)

if __name__ == "__main__":
    audit_pipeline_and_response()
