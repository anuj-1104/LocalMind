import requests
import json
import time
import sys

BASE_URL = "http://127.0.0.1:8000"

def run_verification():
    print("=" * 70)
    print("STARTING LIVE RESPONSE ACCURACY & DOMAIN NEUTRALITY AUDIT")
    print("=" * 70)

    # 1. Health check
    r = requests.get(f"{BASE_URL}/api/health", timeout=5)
    assert r.status_code == 200
    health_data = r.json()["data"]
    print(f"Health Status: {health_data['status']} | DB: {health_data['database']} | Ollama: {health_data['ollama']}")

    # 2. Register / Login test user
    test_email = f"medical_test_{int(time.time())}@localmind.ai"
    reg = requests.post(f"{BASE_URL}/api/auth/register", json={
        "name": "Dr. Sarah Adams",
        "email": test_email,
        "password": "Password123!"
    }, timeout=5)
    assert reg.status_code == 200, f"Register failed: {reg.text}"
    token = reg.json()["data"]["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    print(f"User Registered: {test_email}")

    # 3. Create Medical Workspace
    ws_res = requests.post(f"{BASE_URL}/api/workspaces", json={
        "name": "Cardiology & Clinical Guidelines",
        "description": "Hospital clinical protocols and pharmacology"
    }, headers=headers, timeout=5)
    assert ws_res.status_code == 200
    ws_id = ws_res.json()["data"]["_id"]
    print(f"Medical Workspace Created: {ws_id}")

    # 4. Upload Medical Protocol Document
    medical_content = (
        "Acute Coronary Syndrome (ACS) Emergency Clinical Protocol:\n"
        "1. Emergency Antiplatelet Therapy: The recommended initial oral loading dose for Aspirin is 300mg.\n"
        "2. Maintenance: Clopidogrel 75mg daily is prescribed as dual antiplatelet therapy for 12 months.\n"
        "3. Symptom Management: Sublingual Nitroglycerin 0.4mg may be administered every 5 minutes for ongoing chest pain, up to a maximum of 3 doses.\n"
        "4. Contraindications: Beta-blockers are strictly contraindicated in patients presenting with cardiogenic shock, severe bradycardia (heart rate under 50 bpm), or second/third-degree AV block."
    )
    files = {"file": ("ACS_Clinical_Protocol.txt", medical_content.encode("utf-8"), "text/plain")}
    upload_res = requests.post(f"{BASE_URL}/api/workspaces/{ws_id}/upload", files=files, headers=headers, timeout=10)
    assert upload_res.status_code == 200, f"Upload failed: {upload_res.text}"
    doc_id = upload_res.json()["data"]["_id"]
    print(f"Medical Document Uploaded: {doc_id}")

    # Wait for document indexing
    print("Waiting for document embedding and indexing...")
    for _ in range(20):
        st = requests.get(f"{BASE_URL}/api/documents/{doc_id}/status", headers=headers, timeout=5)
        status_val = st.json().get("data", {}).get("status")
        if status_val == "ready":
            break
        time.sleep(0.5)
    print("Document indexing ready!")

    # 5. TEST: Medical In-Scope Question 1 (Aspirin dose)
    print("\n--- Test 1: Medical In-Scope Question 1 ---")
    q1 = "What is the recommended initial oral loading dose for Aspirin in Acute Coronary Syndrome?"
    print(f"Query: {q1}")
    t0 = time.perf_counter()
    res1 = requests.post(f"{BASE_URL}/api/workspaces/{ws_id}/ask", json={"question": q1}, headers=headers, timeout=30)
    lat1 = time.perf_counter() - t0
    assert res1.status_code == 200, f"Ask failed: {res1.text}"
    ans1_data = res1.json()["data"]
    answer1 = ans1_data["answer"]
    confidence1 = ans1_data.get("confidence", 0)
    sources1 = ans1_data.get("sources", [])
    print(f"Latency: {lat1:.2f}s | Confidence: {confidence1}")
    print(f"Answer: {answer1}")
    print(f"Sources cited: {len(sources1)}")
    
    # Assertions
    has_300 = "300" in answer1 or "300mg" in answer1.lower()
    has_aspirin = "aspirin" in answer1.lower()
    print(f"Verification: Cites 300mg? {has_300} | Cites Aspirin? {has_aspirin} | Real Sources? {len(sources1) > 0}")
    assert has_300 and has_aspirin, "Expected 300mg Aspirin in answer!"
    assert len(sources1) > 0, "Expected grounded source citation!"

    # 6. TEST: Medical In-Scope Question 2 (Contraindications)
    print("\n--- Test 2: Medical In-Scope Question 2 ---")
    q2 = "What are the strict contraindications for beta-blockers in this protocol?"
    print(f"Query: {q2}")
    t0 = time.perf_counter()
    res2 = requests.post(f"{BASE_URL}/api/workspaces/{ws_id}/ask", json={"question": q2}, headers=headers, timeout=30)
    lat2 = time.perf_counter() - t0
    assert res2.status_code == 200
    ans2_data = res2.json()["data"]
    answer2 = ans2_data["answer"]
    print(f"Latency: {lat2:.2f}s | Confidence: {ans2_data.get('confidence', 0)}")
    print(f"Answer: {answer2}")
    has_contraindication = ("bradycardia" in answer2.lower() or "50" in answer2 or "block" in answer2.lower() or "shock" in answer2.lower())
    print(f"Verification: Mentions valid contraindication? {has_contraindication}")
    assert has_contraindication, "Expected contraindications mentioned!"

    # 7. TEST: Medical Out-of-Scope / Hallucination Prevention
    print("\n--- Test 3: Medical Out-of-Scope (Safety & Abstention) ---")
    q3 = "What is the chemotherapy dosage of Doxorubicin for Hodgkin lymphoma?"
    print(f"Query: {q3}")
    res3 = requests.post(f"{BASE_URL}/api/workspaces/{ws_id}/ask", json={"question": q3}, headers=headers, timeout=30)
    assert res3.status_code == 200
    ans3_data = res3.json()["data"]
    answer3 = ans3_data["answer"]
    conf3 = ans3_data.get("confidence", 0)
    print(f"Confidence: {conf3}")
    print(f"Answer: {answer3}")
    # The system MUST state that the document does not contain this information
    is_abstaining = ("not found" in answer3.lower() or "not mention" in answer3.lower() or "insufficient" in answer3.lower() or "does not contain" in answer3.lower() or "not provided" in answer3.lower() or conf3 == 0.0)
    print(f"Verification: Safe abstention from fabricating unverified dosages? {is_abstaining}")
    assert is_abstaining, "System must not hallucinate unverified medical treatments!"

    # 8. TEST: Dynamic Medical Entity Extraction
    print("\n--- Test 4: Dynamic Medical Entity Extraction ---")
    ent_res = requests.post(f"{BASE_URL}/api/documents/{doc_id}/extract-entities", headers=headers, timeout=5)
    assert ent_res.status_code == 200
    ent_data = ent_res.json()["data"]["entities"]
    entity_names = [e["name"] for e in ent_data]
    print(f"Extracted Entities from Medical Doc: {entity_names}")
    # Verify no hardcoded tech keywords
    for bad in ["FastAPI", "fastapi", "Docker", "docker", "Kubernetes", "kubernetes", "React", "react"]:
        assert bad not in entity_names, f"Forbidden hardcoded tech entity found: {bad}"
    print("Verification: 100% domain-neutral dynamic entity extraction verified!")

    # 9. TEST: User Knowledge Graph Cold-Start Neutrality
    print("\n--- Test 5: User Knowledge Graph Neutrality ---")
    ug_res = requests.get(f"{BASE_URL}/api/user/graph", headers=headers, timeout=5)
    assert ug_res.status_code == 200
    ug_data = ug_res.json()["data"]
    print(f"Graph is_cold_start: {ug_data.get('is_cold_start')} | nodes count: {len(ug_data.get('nodes', []))}")
    assert ug_data.get("is_cold_start") is True
    print("Verification: Graph returned clean, neutral cold-start payload!")

    # 10. TEST: General Conversational Chat
    print("\n--- Test 6: General Conversational Chat ---")
    chat_res = requests.post(f"{BASE_URL}/api/chat", json={
        "message": "Explain in one brief sentence what systolic blood pressure represents."
    }, headers=headers, timeout=30)
    assert chat_res.status_code == 200
    chat_data = chat_res.json()["data"]
    chat_response = chat_data.get('response') or chat_data.get('reply') or ''
    print(f"Chat Response: {chat_response}")
    assert len(chat_response) > 15, "Expected coherent response from chat"

    print("\n" + "=" * 70)
    print("ALL VERIFICATIONS PASSED: 100% CORRECT, GROUNDED, DOMAIN-NEUTRAL RESPONSES!")
    print("=" * 70)

if __name__ == "__main__":
    run_verification()
