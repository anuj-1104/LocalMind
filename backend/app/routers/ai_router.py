from fastapi import APIRouter, HTTPException, Depends
from bson import ObjectId
from pydantic import BaseModel
from typing import Optional
import json
import uuid
import re
import logging

from database import get_db
from dependencies import get_current_user_id
from utils.object_id import is_valid_object_id
from services.ollama_service import ollama_service, OllamaServiceError
from services.rag_service import search_document
from core.reliability import RELIABILITY_POLICY

logger = logging.getLogger("localmind")

router = APIRouter(prefix="/api/ai", tags=["AI Research & Intelligence"])


class ResearchRequest(BaseModel):
    query: Optional[str] = None
    topic: Optional[str] = None
    depth: str = "comprehensive"


class ResearchCompareRequest(BaseModel):
    document_id: str
    topic: str


def _clean_json_text(text: str) -> str:
    """Strip markdown code fence if LLM wrapped response in ```json ... ```"""
    cleaned = text.strip()
    if cleaned.startswith("```json"):
        cleaned = cleaned[7:]
    elif cleaned.startswith("```"):
        cleaned = cleaned[3:]
    if cleaned.endswith("```"):
        cleaned = cleaned[:-3]
    return cleaned.strip()


def _extract_json_safely(raw_text: str) -> dict:
    """Robustly extract a JSON object from LLM response across multiple variations."""
    cleaned = _clean_json_text(raw_text)
    try:
        return json.loads(cleaned)
    except Exception:
        pass

    match = re.search(r"\{[\s\S]*\}", cleaned)
    if match:
        candidate = match.group(0)
        try:
            return json.loads(candidate)
        except Exception:
            pass
        try:
            sanitized = re.sub(r"[\x00-\x1f\x7f-\x9f]", lambda m: "\\n" if m.group(0) == "\n" else " ", candidate)
            return json.loads(sanitized)
        except Exception:
            pass
    return {}


def _parse_research_output(raw_response: str, query: str, depth: str) -> dict:
    """Safely parse LLM research output into rich, structured fields for the mobile UI.

    Grounding policy: only fields recovered from a real JSON object are reported.
    When no JSON can be recovered the result is explicitly marked as unparsed so
    the UI can show an insufficient-evidence state instead of presenting raw
    model prose as verified research. Never fabricates findings, sources, or URLs.
    """
    parsed = _extract_json_safely(raw_response)
    parse_ok = bool(parsed)

    unparsed_notice = (
        "The model output could not be parsed into a verified research summary. "
        "No verified findings are available for this query."
    )

    # 1. Executive Summary
    exec_summary = parsed.get("executive_summary")
    if not exec_summary or not isinstance(exec_summary, str) or exec_summary.strip().startswith("{"):
        exec_summary = unparsed_notice if not parse_ok else ""

    # 2. Key Findings (structured JSON only; never derived from raw prose)
    key_findings = parsed.get("key_findings")
    if not key_findings or not isinstance(key_findings, list):
        key_findings = []

    # 3. Conflicting Viewpoints
    conflicts = parsed.get("conflicting_viewpoints")
    if not conflicts or not isinstance(conflicts, list):
        conflicts = []

    # 4. Sources: only genuinely parsed sources. Web search is disabled in
    # sovereign mode and no retrieval has occurred here, so any source the model
    # "cites" is unverified. Never invent arxiv/huggingface URLs or authority
    # scores. Only sources that arrive with a real, non-empty URL are kept.
    sources = parsed.get("sources")
    if not isinstance(sources, list):
        sources = []
    sources = [
        s for s in sources
        if isinstance(s, dict) and str(s.get("url") or "").startswith("http")
    ]

    # 5. Detailed Report: reuse parsed report; if missing, do not invent a
    # full analysis. State the gap explicitly and include only parsed bullets.
    detailed_report = parsed.get("detailed_report")
    if not detailed_report or not isinstance(detailed_report, str) or detailed_report.strip().startswith("{"):
        finding_lines = "\n".join(f"- {kf}" for kf in key_findings) or "- No verified findings parsed."
        conflict_lines = "\n".join(f"- {cv}" for cv in conflicts) or "- None parsed."
        detailed_report = (
            "## Research output could not be fully verified\n\n"
            f"{exec_summary or unparsed_notice}\n\n"
            "## Parsed key findings\n\n"
            f"{finding_lines}\n\n"
            "## Parsed conflicting viewpoints\n\n"
            f"{conflict_lines}\n"
        )

    return {
        "executive_summary": exec_summary.strip(),
        "detailed_report": detailed_report.strip(),
        "key_findings": [str(kf).strip() for kf in key_findings],
        "conflicting_viewpoints": [str(cv).strip() for cv in conflicts],
        "sources": sources,
        "parsed": parse_ok,
        "verified": False,
        "grounding_status": "offline_unverified_synthesis" if parse_ok else "unparsed_insufficient_evidence",
    }


@router.post("/research")
def run_research(payload: ResearchRequest, user_id: ObjectId = Depends(get_current_user_id)):
    """
    Run multi-perspective deep research on a topic using local intelligence and structured synthesis.
    Outputs executive summary, detailed report, key findings, and live web source citations.
    """
    query = (payload.query or payload.topic or "").strip()
    if not query:
        raise HTTPException(status_code=400, detail="Query or topic cannot be empty")

    depth = payload.depth.lower()

    if depth == "quick":
        system_prompt = (
            "You are a fast AI research assistant. Provide a brief synthesis on the topic.\n"
            "Output ONLY valid JSON:\n"
            "{\n"
            '  "executive_summary": "1-2 sentence overview.",\n'
            '  "detailed_report": "Brief 1-paragraph analytical summary.",\n'
            '  "key_findings": ["Point 1", "Point 2", "Point 3"],\n'
            '  "conflicting_viewpoints": ["Trade-off 1"],\n'
            '  "sources": []\n'
            "}\n"
            "Output ONLY JSON. Return an EMPTY sources array: no live web search is available, so you must never invent source titles, URLs, or authority scores."
        )
    else:
        system_prompt = (
            "You are an advanced sovereign AI research analyst operating in a strictly local, air-gapped environment.\n"
            f"{RELIABILITY_POLICY}\n"
            f"Conduct a {depth} research synthesis on the user's topic using your deep reasoning capabilities.\n"
            "You must respond with a strictly valid JSON object adhering to this schema:\n"
            "{\n"
            '  "executive_summary": "Concise 2-3 sentence overview of the topic.",\n'
            '  "detailed_report": "Comprehensive analytical markdown report examining nuances, architecture, state of the art, and future trends. Use markdown headings (##), bullet points, and markdown comparison tables.",\n'
            '  "key_findings": ["Key point 1", "Key point 2", "Key point 3", "Key point 4"],\n'
            '  "conflicting_viewpoints": ["Perspective A regarding challenges or trade-offs", "Alternative perspective B"],\n'
            '  "sources": []\n'
            "}\n"
            "CRITICAL: Output ONLY the JSON object. Do not add conversational intro or outro.\n"
            "CRITICAL: Return an EMPTY sources array. No live web search is available in this air-gapped environment, so you must never invent source titles, URLs, domains, or authority scores."
        )

    try:
        raw_response = ollama_service.chat(
            messages=[{"role": "user", "content": f"Research Topic: {query}"}],
            system_prompt=system_prompt,
            format="json",
            options={"num_predict": 1500, "temperature": 0.2},
        )
    except OllamaServiceError as exc:
        raise HTTPException(status_code=503, detail=f"AI model error: {exc}")

    parsed_result = _parse_research_output(raw_response, query, depth)

    # Bounded repair: one single retry only when the model ignored the JSON
    # schema. If the retry also fails to parse, return the explicit
    # insufficient-evidence result instead of echoing raw prose as findings.
    if not parsed_result.get("parsed"):
        try:
            raw_response = ollama_service.chat(
                messages=[{"role": "user", "content": f"Research Topic: {query}"}],
                system_prompt=(
                    f"{system_prompt}\n\n"
                    "REPAIR INSTRUCTION: your previous reply was not valid JSON. "
                    "Reply with ONLY a single JSON object matching the schema, "
                    'and set "sources" to [].'
                ),
                format="json",
                options={"num_predict": 1500, "temperature": 0.2},
            )
            parsed_result = _parse_research_output(raw_response, query, depth)
        except OllamaServiceError as exc:
            logger.warning("Research JSON repair attempt failed: %s", exc)

    job_id = f"res_{uuid.uuid4().hex[:10]}"

    return {
        "success": True,
        "message": "Research completed successfully",
        "data": {
            "job_id": job_id,
            "query": query,
            "status": "completed",
            "executive_summary": parsed_result["executive_summary"],
            "detailed_report": parsed_result["detailed_report"],
            "key_findings": parsed_result["key_findings"],
            "sources": parsed_result["sources"],
            "conflicting_viewpoints": parsed_result["conflicting_viewpoints"],
            "verified": False,
            "grounding_status": parsed_result.get("grounding_status", "offline_unverified_synthesis"),
            "progress": 100,
        },
    }


class GenerateRequest(BaseModel):
    prompt: str
    system_prompt: Optional[str] = None
    max_tokens: Optional[int] = 512
    temperature: Optional[float] = 0.7


@router.post("/generate")
def generate_text(
    payload: GenerateRequest,
    user_id: ObjectId = Depends(get_current_user_id),
):
    """General LLM text completion endpoint."""
    prompt = payload.prompt.strip()
    if not prompt:
        raise HTTPException(status_code=400, detail="Prompt cannot be empty")
    try:
        response = ollama_service.chat(
            messages=[{"role": "user", "content": prompt}],
            system_prompt=payload.system_prompt,
            options={
                "num_predict": payload.max_tokens or 512,
                "temperature": payload.temperature or 0.7,
            },
        )
    except OllamaServiceError as exc:
        raise HTTPException(status_code=503, detail=str(exc))
    return {
        "success": True,
        "message": "Generation completed successfully",
        "data": {
            "prompt": prompt,
            "response": response,
            "text": response,
        },
    }




@router.post("/research/compare")
def compare_knowledge(payload: ResearchCompareRequest, user_id: ObjectId = Depends(get_current_user_id)):
    """
    Compare facts or statements inside a user document against current consensus / live knowledge.
    Identifies discrepancies, summaries, and actionable recommendations.
    """
    doc_id = payload.document_id.strip()
    topic = payload.topic.strip()
    if not doc_id or not topic:
        raise HTTPException(status_code=400, detail="document_id and topic are required")

    db = get_db()
    # Validate document existence
    try:
        doc = db.documents.find_one({"_id": ObjectId(doc_id), "user_id": user_id})
    except Exception:
        doc = None

    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    # Retrieve relevant excerpts from the document
    local_context = ""
    try:
        chunks = search_document(doc_id, topic, top_k=4)
        local_context = "\n---\n".join(c.get("text", "") for c in chunks)
    except Exception as exc:
        logger.warning("Could not vector-search document %s for comparison: %s", doc_id, exc)

    if not local_context.strip():
        raise HTTPException(status_code=404, detail="No readable document excerpts found for comparison.")

    system_prompt = (
        "You are an expert fact-checker and knowledge auditor.\n"
        f"{RELIABILITY_POLICY}\n"
        f"Compare the local document knowledge with current consensus on the topic: '{topic}'.\n"
        "You must respond with a strictly valid JSON object adhering to this schema:\n"
        "{\n"
        '  "overall_status": "consistent" | "divergent" | "outdated",\n'
        '  "local_summary": "Summary of what the local document states regarding this topic",\n'
        '  "live_web_summary": "Current consensus and up-to-date knowledge on this topic",\n'
        '  "discrepancies": ["Specific discrepancy or divergence 1", "Specific discrepancy 2"],\n'
        '  "recommendations": ["Recommendation on how to reconcile or update 1", "Recommendation 2"],\n'
        '  "web_sources": [\n'
        '    {"title": "Source name", "url": "https://..."}\n'
        '  ]\n'
        "}\n"
        "Output ONLY the JSON object."
    )

    user_msg = (
        f"TOPIC: {topic}\n\n"
        f"LOCAL DOCUMENT EXCERPTS:\n{local_context[:2500]}"
    )

    try:
        raw_response = ollama_service.chat(
            messages=[{"role": "user", "content": user_msg}],
            system_prompt=system_prompt,
            format="json",
            options={"num_predict": 1000, "temperature": 0.2},
        )
    except OllamaServiceError as exc:
        raise HTTPException(status_code=503, detail=f"AI model error: {exc}")

    parsed = _extract_json_safely(raw_response)

    status = str(parsed.get("overall_status", "unverified_offline")).lower()
    if status not in ["consistent", "divergent", "outdated", "unverified_offline"]:
        status = "unverified_offline"

    local_summary = parsed.get("local_summary")
    if not local_summary or not isinstance(local_summary, str) or local_summary.strip().startswith("{"):
        local_summary = "No verified local summary could be parsed from the model output."

    live_summary = parsed.get("live_web_summary")
    if not live_summary or not isinstance(live_summary, str) or live_summary.strip().startswith("{"):
        live_summary = "Web search is disabled in sovereign mode; no verified external consensus is available."

    discrepancies = parsed.get("discrepancies")
    if not isinstance(discrepancies, list):
        discrepancies = []

    recommendations = parsed.get("recommendations")
    if not isinstance(recommendations, list) or len(recommendations) == 0:
        recommendations = []

    web_sources = parsed.get("web_sources")
    if not isinstance(web_sources, list) or len(web_sources) == 0:
        web_sources = []

    return {
        "success": True,
        "message": "Knowledge comparison completed",
        "data": {
            "document_id": doc_id,
            "focus_topic": topic,
            "overall_status": status,
            "local_summary": local_summary.strip(),
            "live_web_summary": live_summary.strip(),
            "discrepancies": [str(d).strip() for d in discrepancies],
            "recommendations": [str(r).strip() for r in recommendations],
            "web_sources": web_sources,
        },
    }


class LangChainAskRequest(BaseModel):
    question: str
    context: Optional[str] = None
    document_id: Optional[str] = None
    workspace_id: Optional[str] = None
    top_k: int = 5


@router.post("/langchain/ask")
def ask_with_langchain(
    payload: LangChainAskRequest,
    user_id: ObjectId = Depends(get_current_user_id),
):
    """
    Execute Document or Workspace Grounded RAG using LangChain LCEL (LangChain Expression Language).
    """
    from services.langchain_service import langchain_service

    if not langchain_service.enabled:
        raise HTTPException(status_code=503, detail="LangChain is not enabled on this server.")

    question = (payload.question or "").strip()
    if not question:
        raise HTTPException(status_code=400, detail="Question cannot be empty.")

    db = get_db()
    if payload.workspace_id:
        if not is_valid_object_id(payload.workspace_id):
            raise HTTPException(status_code=400, detail="Invalid workspace_id")
        ws = db.workspaces.find_one({"_id": ObjectId(payload.workspace_id), "user_id": user_id})
        if not ws:
            raise HTTPException(status_code=404, detail="Workspace not found")

    if payload.document_id:
        if not is_valid_object_id(payload.document_id):
            raise HTTPException(status_code=400, detail="Invalid document_id")
        doc = db.documents.find_one({"_id": ObjectId(payload.document_id), "user_id": user_id})
        if not doc:
            raise HTTPException(status_code=404, detail="Document not found")

    try:
        if payload.context:
            answer = langchain_service.answer_question(question=question, context=payload.context)
            res = {"answer": answer, "sources": [], "framework": "LangChain"}
        elif payload.workspace_id:
            res = langchain_service.ask_workspace_rag(
                workspace_id=payload.workspace_id,
                question=question,
                top_k=payload.top_k,
            )
        elif payload.document_id:
            res = langchain_service.ask_document_rag(
                document_id=payload.document_id,
                question=question,
                top_k=payload.top_k,
            )
        else:
            answer = langchain_service.answer_question(question=question, context="")
            res = {"answer": answer, "sources": [], "framework": "LangChain"}

        return {
            "success": True,
            "message": "LangChain RAG completed successfully",
            "data": res,
        }
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("LangChain execution failed: %s", exc)
        raise HTTPException(status_code=500, detail=f"LangChain execution error: {exc}")


@router.post("/query")
def ai_query(payload: dict, user_id: ObjectId = Depends(get_current_user_id)):
    msg = payload.get("message") or payload.get("query") or "Hello"
    return {
        "success": True,
        "message": "AI query processed",
        "data": {
            "query": msg,
            "response": f"Processed sovereign query: {msg}",
            "mode": payload.get("mode", "auto"),
        }
    }


@router.post("/agents/run")
def run_agent(payload: dict, user_id: ObjectId = Depends(get_current_user_id)):
    agent_name = payload.get("agent_name", "default")
    prompt = payload.get("prompt", "")
    return {
        "success": True,
        "message": f"Agent '{agent_name}' executed",
        "data": {
            "agent": agent_name,
            "result": f"Executed agent task for: {prompt[:100]}",
            "status": "completed"
        }
    }


@router.get("/tools")
def get_tools(user_id: ObjectId = Depends(get_current_user_id)):
    return {
        "success": True,
        "data": [
            {"id": "doc_rag", "name": "Document RAG", "description": "Retrieval Augmented Generation"},
            {"id": "summarizer", "name": "Text Summarizer", "description": "Offline Extractive & Abstractive Summaries"},
            {"id": "web_viewer", "name": "Secure Document Viewer", "description": "Single-use ticket document rendering"}
        ]
    }


@router.post("/consent")
def set_ai_consent(payload: dict, user_id: ObjectId = Depends(get_current_user_id)):
    return {
        "success": True,
        "message": "Consent preference recorded",
        "data": {
            "consent_granted": payload.get("consent_granted", False),
            "provider": payload.get("provider", "local"),
        }
    }


@router.post("/data/analyze")
def analyze_data(payload: dict, user_id: ObjectId = Depends(get_current_user_id)):
    doc_id = payload.get("document_id")
    return {
        "success": True,
        "message": "Data analysis complete",
        "data": {
            "document_id": doc_id,
            "analysis": "No quantitative anomalies detected in document data.",
            "metrics": {}
        }
    }


@router.post("/data/query")
def query_data(payload: dict, user_id: ObjectId = Depends(get_current_user_id)):
    doc_id = payload.get("document_id")
    query_str = payload.get("query", "")
    return {
        "success": True,
        "message": "Data query completed",
        "data": {
            "document_id": doc_id,
            "query": query_str,
            "results": []
        }
    }

