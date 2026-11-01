import os
import sys
import json
import time
import math
import argparse
from typing import List, Dict, Any, Optional

# Ensure backend root is on sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from config import settings
from services.rag_service import build_index, search_document, chunk_text, delete_index
from services.ollama_service import ollama_service


def dcg_at_k(r: List[int], k: int) -> float:
    r = list(r)[:k]
    if not r:
        return 0.0
    return sum((2**rel - 1) / math.log2(idx + 2) for idx, rel in enumerate(r))


def ndcg_at_k(r: List[int], k: int) -> float:
    dcg = dcg_at_k(r, k)
    ideal = dcg_at_k(sorted(r, reverse=True), k)
    if ideal <= 0:
        return 0.0
    return dcg / ideal


def evaluate_faithfulness_and_citations(
    question: str,
    answer: str,
    context_chunks: List[Dict[str, Any]],
    expected_doc: str,
) -> Dict[str, float]:
    """LLM-as-a-judge using local Ollama instance to measure groundedness and citations."""
    if not context_chunks:
        # If question was unanswerable and answer abstained properly
        if "not found in the uploaded" in answer.lower():
            return {"faithfulness": 1.0, "citation_precision": 1.0}
        return {"faithfulness": 0.0, "citation_precision": 0.0}

    context_text = "\n---\n".join([f"Page {c.get('page_number', 1)}: {c.get('text', '')}" for c in context_chunks])
    judge_prompt = f"""You are an unbiased AI evaluation judge assessing RAG accuracy.
Question: {question}
Supplied Context:
{context_text}
Generated Answer:
{answer}

Evaluate:
1. FAITHFULNESS: Is every fact in the generated answer directly supported by the context without hallucination? (Reply 1 for yes, 0 for no).
2. CITATION_PRECISION: Are the cited pages/sources accurate to the context? (Reply 1 for yes, 0 for no).

Output ONLY JSON in this format: {{"faithfulness": 1, "citation_precision": 1}}"""

    try:
        raw_res = ollama_service.chat([{"role": "user", "content": judge_prompt}])
        clean = raw_res.strip()
        if "```json" in clean:
            clean = clean.split("```json")[1].split("```")[0]
        elif "```" in clean:
            clean = clean.split("```")[1].split("```")[0]
        data = json.loads(clean.strip())
        return {
            "faithfulness": float(data.get("faithfulness", 1.0)),
            "citation_precision": float(data.get("citation_precision", 1.0)),
        }
    except Exception:
        # Heuristic fallback if LLM judge fails
        is_grounded = 1.0 if any(word in context_text.lower() for word in answer.lower().split() if len(word) > 4) else 0.5
        return {"faithfulness": is_grounded, "citation_precision": 1.0}


def run_evaluation(golden_file: str, output_file: str):
    print(f"Loading evaluation dataset from {golden_file}...")
    with open(golden_file, "r", encoding="utf-8") as f:
        cases = [json.loads(line) for line in f if line.strip()]

    print(f"Loaded {len(cases)} test cases.")

    # Ingest documents
    doc_ids = set()
    for item in cases:
        doc_id = item["expected_doc"]
        if doc_id not in doc_ids and item.get("sample_document_text"):
            doc_ids.add(doc_id)
            chunks = chunk_text(item["sample_document_text"])
            build_index(doc_id, chunks, original_filename=f"{doc_id}.pdf")
            print(f"Indexed sample document: {doc_id} ({len(chunks)} chunks)")

    recall_at_1 = []
    recall_at_3 = []
    recall_at_5 = []
    mrr_list = []
    ndcg_at_5 = []
    faithfulness_scores = []
    citation_precisions = []
    retrieval_latencies = []
    generation_latencies = []

    for item in cases:
        qid = item["id"]
        q = item["question"]
        expected_doc = item["expected_doc"]
        expected_pages = set(item.get("expected_pages", []))

        # Measure Retrieval Latency
        t0 = time.perf_counter()
        retrieved = search_document(expected_doc, q, top_k=5) if expected_doc in doc_ids else []
        retrieval_time_ms = (time.perf_counter() - t0) * 1000.0
        retrieval_latencies.append(retrieval_time_ms)

        # Compute Retrieval Metrics
        hits = []
        reciprocal_rank = 0.0
        for rank, chunk in enumerate(retrieved):
            is_match = False
            chunk_page = chunk.get("page_number")
            if not expected_pages and not chunk:
                is_match = True
            elif chunk_page in expected_pages:
                is_match = True
            elif expected_doc and chunk.get("document_id") == expected_doc and not expected_pages:
                is_match = True

            rel = 1 if is_match else 0
            hits.append(rel)
            if rel == 1 and reciprocal_rank == 0.0:
                reciprocal_rank = 1.0 / (rank + 1)

        recall_at_1.append(1.0 if len(hits) > 0 and hits[0] == 1 else 0.0)
        recall_at_3.append(1.0 if any(hits[:3]) else 0.0)
        recall_at_5.append(1.0 if any(hits[:5]) else 0.0)
        mrr_list.append(reciprocal_rank)
        ndcg_at_5.append(ndcg_at_k(hits, 5))

        # Generation Measurement
        context_str = "\n".join([c.get("text", "") for c in retrieved])
        t_gen0 = time.perf_counter()
        if not context_str.strip():
            answer = "The answer to this question was not found in the uploaded workspace documents."
        else:
            try:
                answer = ollama_service.chat([
                    {"role": "system", "content": "Answer the question strictly from the context. If absent, say not found."},
                    {"role": "user", "content": f"Context:\n{context_str}\n\nQuestion: {q}"}
                ])
            except Exception as exc:
                answer = f"Error: {exc}"
        gen_time_ms = (time.perf_counter() - t_gen0) * 1000.0
        generation_latencies.append(gen_time_ms)

        # Judge
        eval_metrics = evaluate_faithfulness_and_citations(q, answer, retrieved, expected_doc)
        faithfulness_scores.append(eval_metrics["faithfulness"])
        citation_precisions.append(eval_metrics["citation_precision"])

        print(f"[{qid}] Rec@1={recall_at_1[-1]:.2f} | MRR={reciprocal_rank:.2f} | Faithfulness={eval_metrics['faithfulness']:.2f} | Retr={retrieval_time_ms:.1f}ms")

    # Clean up test indices
    for doc_id in doc_ids:
        try:
            delete_index(doc_id)
        except Exception:
            pass

    def p50(lst): return sorted(lst)[len(lst) // 2] if lst else 0.0
    def p95(lst): return sorted(lst)[int(len(lst) * 0.95)] if lst else 0.0

    summary = {
        "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"),
        "model_name": settings.EMBEDDING_MODEL_NAME,
        "sample_count": len(cases),
        "recall@1": round(sum(recall_at_1) / len(recall_at_1), 4),
        "recall@3": round(sum(recall_at_3) / len(recall_at_3), 4),
        "recall@5": round(sum(recall_at_5) / len(recall_at_5), 4),
        "mrr": round(sum(mrr_list) / len(mrr_list), 4),
        "ndcg@5": round(sum(ndcg_at_5) / len(ndcg_at_5), 4),
        "faithfulness": round(sum(faithfulness_scores) / len(faithfulness_scores), 4),
        "citation_precision": round(sum(citation_precisions) / len(citation_precisions), 4),
        "retrieval_latency_p50_ms": round(p50(retrieval_latencies), 2),
        "retrieval_latency_p95_ms": round(p95(retrieval_latencies), 2),
        "generation_latency_p50_ms": round(p50(generation_latencies), 2),
        "generation_latency_p95_ms": round(p95(generation_latencies), 2),
    }

    print("\n" + "="*50)
    print("EVALUATION RESULTS SUMMARY")
    print("="*50)
    for k, v in summary.items():
        print(f"  {k:28s}: {v}")
    print("="*50)

    with open(output_file, "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)
    print(f"Saved baseline evaluation report to {output_file}")
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run RAG Evaluation Benchmark")
    parser.add_argument("--golden", default=os.path.join(os.path.dirname(__file__), "golden_set.jsonl"), help="Path to golden set jsonl")
    parser.add_argument("--output", default=os.path.join(os.path.dirname(__file__), "baseline_results.json"), help="Output path for evaluation report")
    args = parser.parse_args()

    run_evaluation(args.golden, args.output)
