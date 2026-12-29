import sys
import os

ws_path = r"D:\Local Mind Ai\LocalMindAI-backend\backend\app\routers\workspace_router.py"
with open(ws_path, "r", encoding="utf-8") as f:
    ws_content = f.read()

target1 = 'yield format_sse("sources", {"sources": active_sources, "confidence": confidence})'
replacement1 = 'yield format_sse("sources", {"sources": active_sources, "confidence": confidence, "grounding_confidence": get_grounding_confidence(relevant)})'

target2 = """    try:
        answer = ollama_service.answer_from_context(question, context, sources=sources)
    except OllamaServiceError as exc:
        raise HTTPException(status_code=503, detail=str(exc))

    if _answer_not_found(answer):"""

replacement2 = """    try:
        answer = ollama_service.answer_from_context(question, context, sources=sources)
    except OllamaServiceError as exc:
        raise HTTPException(status_code=503, detail=str(exc))

    if getattr(settings, "RAG_CITATION_VALIDATION_ENABLED", True) and sources:
        answer = validate_and_sanitize_citations(answer, len(sources))

    if _answer_not_found(answer):"""

target3 = """        "data": {
            "answer": answer,
            "response": answer,
            "sources": sources,
            "confidence": confidence,
            "summarized": False,
        },"""

replacement3 = """        "data": {
            "answer": answer,
            "response": answer,
            "sources": sources,
            "confidence": confidence,
            "grounding_confidence": get_grounding_confidence(relevant),
            "summarized": False,
        },"""

assert target1 in ws_content, "target1 missing in workspace_router"
assert target2 in ws_content, "target2 missing in workspace_router"
assert target3 in ws_content, "target3 missing in workspace_router"

ws_content = ws_content.replace(target1, replacement1, 1)
ws_content = ws_content.replace(target2, replacement2, 1)
ws_content = ws_content.replace(target3, replacement3, 1)

with open(ws_path, "w", encoding="utf-8") as f:
    f.write(ws_content)
print("Updated workspace_router.py")

doc_path = r"D:\Local Mind Ai\LocalMindAI-backend\backend\app\routers\document_router.py"
with open(doc_path, "r", encoding="utf-8") as f:
    doc_content = f.read()

doc_target_import = "from core.reliability import sanitize_filename_for_prompt, validate_retrieved_chunks"
doc_repl_import = "from core.reliability import sanitize_filename_for_prompt, validate_retrieved_chunks, validate_and_sanitize_citations, get_grounding_confidence"
assert doc_target_import in doc_content, "doc_target_import missing"
doc_content = doc_content.replace(doc_target_import, doc_repl_import, 1)

doc_target1 = """                    if _answer_not_found(full):
                        active_sources = []
                        yield format_sse("sources", {"sources": []})
                    else:
                        yield format_sse("sources", {"sources": active_sources})"""

doc_repl1 = """                    if _answer_not_found(full):
                        active_sources = []
                        yield format_sse("sources", {"sources": []})
                    else:
                        yield format_sse("sources", {"sources": active_sources, "grounding_confidence": get_grounding_confidence(chunks)})"""

assert doc_target1 in doc_content, "doc_target1 missing"
doc_content = doc_content.replace(doc_target1, doc_repl1, 1)

doc_target2 = """    try:
        answer = ollama_service.answer_from_context(
            question,
            context,
            sources=doc_source,
        )
    except OllamaServiceError as exc:
        raise HTTPException(status_code=503, detail=str(exc))

    if _answer_not_found(answer):"""

doc_repl2 = """    try:
        answer = ollama_service.answer_from_context(
            question,
            context,
            sources=doc_source,
        )
    except OllamaServiceError as exc:
        raise HTTPException(status_code=503, detail=str(exc))

    if getattr(settings, "RAG_CITATION_VALIDATION_ENABLED", True) and relevant_chunks:
        answer = validate_and_sanitize_citations(answer, len(relevant_chunks))

    if _answer_not_found(answer):"""

assert doc_target2 in doc_content, "doc_target2 missing"
doc_content = doc_content.replace(doc_target2, doc_repl2, 1)

doc_target3 = """            "sources": relevant_chunks[:FINAL_CONTEXT_CHUNKS],
            "confidence": 0.85,
            "grounded": True,"""

doc_repl3 = """            "sources": relevant_chunks[:FINAL_CONTEXT_CHUNKS],
            "confidence": 0.85,
            "grounding_confidence": get_grounding_confidence(relevant_chunks),
            "grounded": True,"""

assert doc_target3 in doc_content, "doc_target3 missing"
doc_content = doc_content.replace(doc_target3, doc_repl3, 1)

with open(doc_path, "w", encoding="utf-8") as f:
    f.write(doc_content)
print("Updated document_router.py")
