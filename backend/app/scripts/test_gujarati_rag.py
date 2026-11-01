import requests
import time
import json
import uuid

BASE = "http://127.0.0.1:8000"

def test_gujarati_rag():
    print("=" * 70)
    print("TESTING GUJARATI MULTILINGUAL RAG & HALLUCINATION CHECK")
    print("=" * 70)

    # 1. Register test user
    email = f"guj_eval_{uuid.uuid4().hex[:6]}@example.com"
    pwd = "EvalPassword123!"
    r_reg = requests.post(f"{BASE}/api/auth/register", json={"name": "Gujarati User", "email": email, "password": pwd})
    token = r_reg.json()["data"]["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Create Workspace
    r_ws = requests.post(f"{BASE}/api/workspaces", json={"name": "Gujarati KB", "description": "Gujarati Language Test"}, headers=headers)
    ws_id = r_ws.json()["data"]["_id"]

    # 3. Upload Document in Gujarati
    doc_content = (
        "કમ્પ્યુટર સાયન્સ પરિચય\n"
        "અલ્ગોરિથમ (Algorithm): અલ્ગોરિથમ એ કોઈપણ ચોક્કસ સમસ્યા અથવા કાર્ય પૂર્ણ કરવા માટે તબક્કાવાર પગલાંઓનો સેટ છે.\n"
        "મશીન લર્નિંગ (Machine Learning): મશીન લર્નિંગ એ આર્ટિફિશિયલ ઇન્ટેલિજન્સ (AI) નો એક ભાગ છે જેમાં કમ્પ્યુટર ડેટા પરથી જાતે શીખે છે.\n"
        "પાયથોન (Python) પ્રોગ્રામિંગ ભાષા 1991 માં ગિડો વાન રોસમ દ્વારા બનાવવામાં આવી હતી.\n"
    )
    files = {"file": ("gujarati_cs.txt", doc_content.encode("utf-8"), "text/plain")}
    r_up = requests.post(f"{BASE}/api/workspaces/{ws_id}/upload", files=files, headers=headers)
    doc_id = r_up.json()["data"]["_id"]

    # Wait for ready
    for _ in range(40):
        r_st = requests.get(f"{BASE}/api/documents/{doc_id}/status", headers=headers)
        if r_st.json().get("data", {}).get("status") == "ready":
            break
        time.sleep(0.5)

    print(f"Document uploaded and indexed: {doc_id}")

    # Test queries in Gujarati
    queries = [
        ("અલ્ગોરિથમ એટલે શું?", True), # In-scope
        ("પાયથોન ભાષા ક્યારે અને કોણે બનાવી હતી?", True), # In-scope
        ("સૂર્યમંડળમાં કેટલા ગ્રહો છે?", False) # Out-of-scope negative question
    ]

    results = []
    for q, in_scope in queries:
        t0 = time.perf_counter()
        r = requests.post(f"{BASE}/api/workspaces/{ws_id}/ask", json={"question": q}, headers=headers)
        lat = round((time.perf_counter() - t0) * 1000, 1)

        data = r.json().get("data", {})
        ans = data.get("answer", "")
        sources = data.get("sources", [])

        results.append({
            "question": q,
            "in_scope": in_scope,
            "latency_ms": lat,
            "sources_count": len(sources),
            "answer": ans
        })
        print(f"Query executed: lat={lat}ms, sources={len(sources)}")

    with open("gujarati_rag_eval.json", "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2, ensure_ascii=False)
    print("Results saved to gujarati_rag_eval.json successfully!")

if __name__ == "__main__":
    test_gujarati_rag()
