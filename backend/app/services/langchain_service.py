"""
LangChain Integration Service for LocalMind AI.
Provides LangChain LCEL RAG Chains, RecursiveCharacterTextSplitter,
and Ollama LLM integration alongside the native high-performance engine.
"""
import logging
from typing import List, Dict, Any, Optional

from config import settings
from core.prompts import DYNAMIC_RAG_PROMPT_TEMPLATE
from services.rag_service import search_document, search_workspace
from core.reliability import validate_retrieved_chunks, NO_CONTEXT_RESPONSE
from bson import ObjectId
from database import get_db

logger = logging.getLogger("localmind")

try:
    from langchain_ollama import ChatOllama
    from langchain_core.prompts import ChatPromptTemplate
    from langchain_core.output_parsers import StrOutputParser
    from langchain_text_splitters import RecursiveCharacterTextSplitter
    HAS_LANGCHAIN = True
except ImportError:
    HAS_LANGCHAIN = False
    logger.warning("LangChain packages not installed. Run 'pip install langchain langchain-ollama'")


class LangChainService:
    """Enterprise LangChain RAG & Chain Service."""

    def __init__(self):
        self.enabled = HAS_LANGCHAIN
        self._llm = None
        self._chain = None

    def get_llm(self, model: Optional[str] = None):
        """Lazy-init ChatOllama instance."""
        if not self.enabled:
            raise RuntimeError("LangChain is not available in this environment.")
        
        target_model = model or settings.OLLAMA_MODEL
        return ChatOllama(
            base_url=settings.OLLAMA_BASE_URL,
            model=target_model,
            num_ctx=settings.OLLAMA_NUM_CTX,
            temperature=0.2,
            num_predict=settings.OLLAMA_NUM_PREDICT,
        )

    def get_rag_chain(self, model: Optional[str] = None):
        """Build a LangChain LCEL (LangChain Expression Language) RAG Chain."""
        if not self.enabled:
            raise RuntimeError("LangChain is not available in this environment.")

        prompt = ChatPromptTemplate.from_messages([
            ("system", DYNAMIC_RAG_PROMPT_TEMPLATE.replace("{context}", "{context}")),
            ("user", "{question}"),
        ])
        llm = self.get_llm(model=model)
        output_parser = StrOutputParser()

        # LCEL Pipe: prompt -> llm -> parser
        return prompt | llm | output_parser

    def split_text(
        self,
        text: str,
        chunk_size: int = 250,
        chunk_overlap: int = 50,
    ) -> List[str]:
        """Split text using LangChain's RecursiveCharacterTextSplitter."""
        if not self.enabled:
            raise RuntimeError("LangChain is not available.")
        
        splitter = RecursiveCharacterTextSplitter(
            chunk_size=chunk_size,
            chunk_overlap=chunk_overlap,
            separators=["\n\n", "\n", ". ", " ", ""],
        )
        return splitter.split_text(text)

    def answer_question(self, question: str, context: str, model: Optional[str] = None) -> str:
        """Execute the LangChain LCEL RAG chain synchronously."""
        chain = self.get_rag_chain(model=model)
        return chain.invoke({"context": context, "question": question})

    def ask_document_rag(
        self,
        document_id: str,
        question: str,
        top_k: int = 5,
        model: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Full end-to-end RAG pipeline using FAISS vector retrieval + LangChain LCEL."""
        chunks = search_document(document_id, question, top_k=top_k, allow_fallback=False)
        chunks = validate_retrieved_chunks(chunks, {str(document_id)}, settings.RAG_MIN_SCORE)
        if not chunks:
            return {
                "answer": NO_CONTEXT_RESPONSE,
                "sources": [],
                "framework": "LangChain",
            }

        def _format_chunk(c: Dict[str, Any]) -> str:
            text = c.get("text", "")
            fname = c.get("original_filename") or "Document"
            page = c.get("page_number")
            if page is not None:
                return f"[DOCUMENT: {fname} | Page: {page}]\n{text}"
            return f"[DOCUMENT: {fname}]\n{text}" if fname != "Document" else text

        context = "\n\n---\n\n".join(_format_chunk(c) for c in chunks)
        answer = self.answer_question(question, context, model=model)

        return {
            "answer": answer,
            "sources": chunks,
            "framework": "LangChain",
        }

    def ask_workspace_rag(
        self,
        workspace_id: str,
        question: str,
        top_k: int = 5,
        model: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Multi-document Workspace RAG executed with LangChain LCEL."""
        allowed_ids = set()
        try:
            db = get_db()
            ws = db.workspaces.find_one({"_id": ObjectId(workspace_id)})
            if ws:
                allowed_ids = {str(d) for d in (ws.get("document_ids") or [])}
        except Exception:
            pass

        chunks = search_workspace(workspace_id, question, top_k=top_k, allow_fallback=False)
        chunks = validate_retrieved_chunks(chunks, allowed_ids, settings.RAG_MIN_SCORE)
        if not chunks:
            return {
                "answer": NO_CONTEXT_RESPONSE,
                "sources": [],
                "framework": "LangChain",
            }

        def _format_chunk(c: Dict[str, Any]) -> str:
            text = c.get("text", "")
            fname = c.get("original_filename") or "Document"
            page = c.get("page_number")
            if page is not None:
                return f"[DOCUMENT: {fname} | Page: {page}]\n{text}"
            return f"[DOCUMENT: {fname}]\n{text}" if fname != "Document" else text

        context = "\n\n---\n\n".join(_format_chunk(c) for c in chunks)
        answer = self.answer_question(question, context, model=model)

        return {
            "answer": answer,
            "sources": chunks,
            "framework": "LangChain",
        }


# Singleton export
langchain_service = LangChainService()
