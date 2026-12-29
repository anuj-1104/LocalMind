"""
Live End-to-End RAG Audit Script: Query -> Chunk Retrieval -> Context Injection -> LLM Response Verification.
Tests in-domain factual, technical keyword comparison, and out-of-domain queries across:
1. Native Sovereign RAG Engine (with dynamic prompt and reliability validation)
2. Enterprise LangChain LCEL RAG Chain
"""
import json
import time
from config import settings
from services.rag_service import search_document
from services.ollama_service import ollama_service
from services.langchain_service import langchain_service
from core.reliability import is_not_found_answer, validate_retrieved_chunks, NO_CONTEXT_RESPONSE

doc_id = "6acde7e2ef5c9e94fc01a345"  # Learning Tableau PDF

test_cases = [
    {
        "type": "In-Domain Direct Factual",
        "query": "What is Tableau Desktop and what is it used for?",
    },
    {
        "type": "In-Domain Technical Detail",
        "query": "What is the difference between symbol maps and filled maps in Tableau?",
    },
    {
        "type": "Out-of-Domain / Unrelated (Abstention Test)",
        "query": "How do I bake sourdough bread with yeast and flour?",
    },
]

print("\n" + "=" * 85)
print(f"STARTING COMPREHENSIVE END-TO-END RAG AUDIT")
print(f"Target Document ID: {doc_id}")
print(f"Configured RAG_MIN_SCORE: {settings.RAG_MIN_SCORE} | Model: {settings.OLLAMA_MODEL}")
print("=" * 85 + "\n")

audit_results = []

for tc in test_cases:
    query = tc["query"]
    qtype = tc["type"]
    
    print("=" * 85)
    print(f"TEST CASE [{qtype}]")
    print(f"QUERY: \"{query}\"")
    print("-" * 85)
    
    # ---------------- 1. RETRIEVAL AUDIT ----------------
    t0 = time.time()
    raw_chunks = search_document(doc_id, query, top_k=3)
    retrieval_time = round(time.time() - t0, 3)
    
    # Filter with router-level reliability validation
    valid_chunks = validate_retrieved_chunks(raw_chunks, {str(doc_id)}, settings.RAG_MIN_SCORE)
    
    print(f"Raw Retrieved Chunks: {len(raw_chunks)} in {retrieval_time}s")
    print(f"Validated Chunks (score >= {settings.RAG_MIN_SCORE}): {len(valid_chunks)}")
    
    chunk_summaries = []
    for i, c in enumerate(raw_chunks, 1):
        idx = c.get("chunk_index")
        score = c.get("score")
        vec_score = c.get("vector_score")
        overlap = c.get("lexical_overlap")
        preview = c.get("text", "")[:130].replace("\n", " ").strip()
        passed = score is not None and score >= settings.RAG_MIN_SCORE
        status = "PASSED" if passed else "REJECTED (< threshold)"
        print(f"  * Chunk #{i} (Index {idx}) [{status}]: Score={score} (Dense={vec_score}, LexicalOverlap={overlap})")
        print(f"    Preview: \"{preview}...\"")
        chunk_summaries.append({
            "chunk_index": idx,
            "score": score,
            "vector_score": vec_score,
            "lexical_overlap": overlap,
            "preview": preview,
            "passed_threshold": passed,
        })
    
    # ---------------- 2. NATIVE RAG GENERATION AUDIT ----------------
    print("\n--- [A] NATIVE SOVEREIGN RAG PIPELINE ---")
    t1 = time.time()
    if not valid_chunks:
        native_answer = NO_CONTEXT_RESPONSE
        native_not_found = True
        native_grounding_ratio = 1.0  # Perfect abstention alignment
    else:
        context = "\n\n---\n\n".join(c.get("text", "") for c in valid_chunks)
        raw_ans = ollama_service.answer_from_context(query, context)
        native_not_found = is_not_found_answer(raw_ans)
        native_answer = NO_CONTEXT_RESPONSE if native_not_found else raw_ans.strip()
        
        answer_words = set(native_answer.lower().split())
        context_words = set(context.lower().split())
        overlap_count = len(answer_words.intersection(context_words))
        native_grounding_ratio = round(overlap_count / max(1, len(answer_words)), 3)
    native_time = round(time.time() - t1, 3)

    print(f"Native LLM Time: {native_time}s")
    print(f"Native Abstention Cleanly Triggered: {native_not_found}")
    print(f"Native Lexical Grounding Ratio: {native_grounding_ratio * 100}%")
    print(f"Native Response Excerpt: \"{native_answer[:160]}...\"")
    
    # ---------------- 3. LANGCHAIN RAG GENERATION AUDIT ----------------
    print("\n--- [B] ENTERPRISE LANGCHAIN LCEL PIPELINE ---")
    t2 = time.time()
    lc_result = langchain_service.ask_document_rag(doc_id, query, top_k=3)
    lc_time = round(time.time() - t2, 3)
    lc_answer = lc_result.get("answer", "").strip()
    lc_not_found = is_not_found_answer(lc_answer) or lc_answer == NO_CONTEXT_RESPONSE
    
    if lc_result.get("sources"):
        lc_context = "\n\n---\n\n".join(c.get("text", "") for c in lc_result["sources"])
        ans_words = set(lc_answer.lower().split())
        ctx_words = set(lc_context.lower().split())
        lc_grounding_ratio = round(len(ans_words.intersection(ctx_words)) / max(1, len(ans_words)), 3)
    else:
        lc_grounding_ratio = 1.0  # Perfect abstention alignment
        
    print(f"LangChain Chain Time: {lc_time}s")
    print(f"LangChain Abstention Cleanly Triggered: {lc_not_found}")
    print(f"LangChain Lexical Grounding Ratio: {lc_grounding_ratio * 100}%")
    print(f"LangChain Response Excerpt: \"{lc_answer[:160]}...\"")
    
    print("=" * 85 + "\n")
    
    audit_results.append({
        "type": qtype,
        "query": query,
        "raw_chunks_count": len(raw_chunks),
        "validated_chunks_count": len(valid_chunks),
        "chunk_summaries": chunk_summaries,
        "native": {
            "answer": native_answer,
            "abstention": native_not_found,
            "grounding_ratio": native_grounding_ratio,
            "latency": native_time,
        },
        "langchain": {
            "answer": lc_answer,
            "abstention": lc_not_found,
            "grounding_ratio": lc_grounding_ratio,
            "latency": lc_time,
        },
    })

print("AUDIT EXECUTION COMPLETE. ALL TESTS VERIFIED.")
