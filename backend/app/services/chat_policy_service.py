"""
Domain-independent response policy and depth classifier for Simple Chat.
Determines token budgets and formatting guidelines based on the user's query.
"""
from dataclasses import dataclass
from enum import Enum
import re
from typing import List, Dict, Optional


class ResponseMode(str, Enum):
    SHORT = "short"
    NORMAL = "normal"
    DETAILED = "detailed"
    STRUCTURED = "structured"
    CODE = "code"


@dataclass(frozen=True)
class ModeConfig:
    mode: ResponseMode
    max_tokens: int
    depth_instruction: str


MAX_TOKEN_BUDGETS = {
    ResponseMode.SHORT: 512,
    ResponseMode.NORMAL: 1024,
    ResponseMode.STRUCTURED: 1536,
    ResponseMode.CODE: 1536,
    ResponseMode.DETAILED: 2048,
}

DEPTH_INSTRUCTIONS = {
    ResponseMode.SHORT: "RESPONSE GUIDELINE: Keep the answer concise, direct, and to the point.",
    ResponseMode.NORMAL: "RESPONSE GUIDELINE: Provide a clear, balanced explanation with clean formatting where appropriate.",
    ResponseMode.STRUCTURED: "RESPONSE GUIDELINE: Structure the response clearly using clean bullet points or numbered steps.",
    ResponseMode.CODE: "RESPONSE GUIDELINE: Provide clean, working code in markdown code blocks with clear explanations where helpful.",
    ResponseMode.DETAILED: "RESPONSE GUIDELINE: Provide a comprehensive and well-organized explanation covering the relevant details.",
}

# Pre-compiled classification patterns for efficiency and clean intent detection
_CODE_RE = re.compile(
    r"\b(?:code|snippet)\b"
    r"|\b(?:write|create|generate|implement|debug)\b.*\b(?:code|script|function|query|algorithm|snippet)\b"
    r"|\b(?:how\s+to\s+implement|how\s+to\s+code|how\s+to\s+write)\b"
    r"|\b(?:in\s+python|in\s+javascript|in\s+typescript|in\s+java|in\s+c\+\+|in\s+cpp|in\s+c#|in\s+golang|in\s+rust|in\s+sql|in\s+bash)\b"
    r"|\b(?:regex|regular\s+expression|sql\s+query|bash\s+script|powershell\s+script|source\s+code)\b"
    r"|```",
    re.IGNORECASE,
)

_STRUCTURED_RE = re.compile(
    r"\b(?:bullet\s*points?|bulleted|bullets?|numbered\s+(?:list|points?|steps?)|in\s+\d+\s+points?|in\s+\d+\s+bullet\s*points?)\b"
    r"|\b(?:\d+\s+(?:points?|bullets?|steps?|reasons?|items?|features?|tips?|advantages?|disadvantages?))\b"
    r"|\b(?:compare|comparison|versus|\bvs\.?\b|difference(?:s)?\s+between|list|checklist|pros\s+and\s+cons|trade-offs)\b"
    r"|\b(?:step\s+by\s+step|steps\s+to|procedure\s+for|process\s+of|instructions\s+for|recipe\s+for)\b",
    re.IGNORECASE,
)

_DETAIL_RE = re.compile(
    r"\b(?:in\s+detail|detailed|in-depth|deep\s+dive|thoroughly|comprehensively|completely|all\s+aspects|elaborate\s+on)\b"
    r"|\b(?:complete|comprehensive|thorough|extensive)\s+(?:explanation|guide|overview|analysis|breakdown)\b",
    re.IGNORECASE,
)

_BREVITY_RE = re.compile(
    r"\b(?:short|brief|concise|quick)\s+answer\b"
    r"|\b(?:in\s+)?(?:short|briefly|in\s+brief|in\s+a\s+nutshell|concisely)\b"
    r"|\b(?:in\s+)?(?:one|1|single)\s+(?:sentence|line|phrase|word)\b"
    r"|\b(?:just|only)\s+(?:the\s+)?(?:answer|definition|fact|result)\b"
    r"|\b(?:keep\s+it\s+)?(?:short|brief|concise)\b"
    r"|\b(?:summarize|summarise)\s+in\s+(?:one|1)\s+(?:sentence|line)\b"
    r"|\btl;?dr\b",
    re.IGNORECASE,
)

_SHORT_FACTUAL_RE = re.compile(
    r"^(?:hi|hello|hey|good\s+(?:morning|afternoon|evening)|howdy|greetings|thank\s+you|thanks|bye|goodbye|see\s+you)[\s!.]*$"
    r"|^(?:who\s+are\s+you|what\s+is\s+your\s+name|what\s+can\s+you\s+do)[\s?.]*$"
    r"|\b(?:what\s+is\s+the\s+capital\s+of|who\s+is|who\s+was|who\s+wrote|who\s+invented|who\s+discovered)\b"
    r"|\b(?:what\s+year|when\s+was|when\s+did|how\s+old\s+is|how\s+tall\s+is|distance\s+between)\b"
    r"|\b(?:define|definition\s+of|meaning\s+of|yes\s+or\s+no|true\s+or\s+false)\b"
    r"|^(?:what|who|when|where|which)\s+is\s+[a-zA-Z0-9\s'-]{1,30}\??$"
    r"|^(?:calculate|convert)\s+[a-zA-Z0-9\s.,/*+-]{1,40}\??$",
    re.IGNORECASE,
)

FOLLOWUP_PRONOUNS = {
    "it", "its", "this", "that", "these", "those", "they", "them", "their",
    "he", "him", "his", "she", "her", "hers", "above", "previous",
}

_FOLLOWUP_RE = re.compile(
    r"\b(?:why\s+so|how\s+so|why\s+did\s+that|what\s+about\s+that)\b"
    r"|\b(?:give\s+(?:an?\s+)?example\s+of\s+(?:that|it|this))\b"
    r"|\b(?:can\s+you\s+elaborate\s+on\s+that|tell\s+me\s+more\s+about\s+(?:it|this|that))\b"
    r"|\b(?:continue|go\s+on|next|and\s+then|what\s+else|what\s+did\s+you\s+mean|in\s+your\s+previous\s+response)\b"
    r"|\b(?:translate\s+(?:this|that|it)|write\s+code\s+for\s+(?:it|this|that))\b",
    re.IGNORECASE,
)


def classify_response_mode(message: str) -> ModeConfig:
    """Classify the requested response mode based on user message structure and intent."""
    text = (message or "").strip()
    if not text:
        return ModeConfig(ResponseMode.SHORT, MAX_TOKEN_BUDGETS[ResponseMode.SHORT], DEPTH_INSTRUCTIONS[ResponseMode.SHORT])

    if _CODE_RE.search(text):
        return ModeConfig(ResponseMode.CODE, MAX_TOKEN_BUDGETS[ResponseMode.CODE], DEPTH_INSTRUCTIONS[ResponseMode.CODE])

    has_structured = _STRUCTURED_RE.search(text)
    has_numbered_parts = bool(re.search(r"(?:^|\n|\s)(?:1\.|1\)|[a-z]\))\s+.*\n\s*(?:2\.|2\)|[b-z]\))\s+", text))
    if has_structured or has_numbered_parts or text.count("?") >= 2:
        budget = 768 if _BREVITY_RE.search(text) else MAX_TOKEN_BUDGETS[ResponseMode.STRUCTURED]
        return ModeConfig(ResponseMode.STRUCTURED, budget, DEPTH_INSTRUCTIONS[ResponseMode.STRUCTURED])

    if _DETAIL_RE.search(text):
        return ModeConfig(ResponseMode.DETAILED, MAX_TOKEN_BUDGETS[ResponseMode.DETAILED], DEPTH_INSTRUCTIONS[ResponseMode.DETAILED])

    if _BREVITY_RE.search(text) or _SHORT_FACTUAL_RE.search(text):
        return ModeConfig(ResponseMode.SHORT, MAX_TOKEN_BUDGETS[ResponseMode.SHORT], DEPTH_INSTRUCTIONS[ResponseMode.SHORT])

    # Very short lookups (<= 6 words) without explanatory verbs
    words = text.split()
    if len(words) <= 6 and not any(w in text.lower() for w in ("explain", "why", "how", "describe", "elaborate")):
        return ModeConfig(ResponseMode.SHORT, MAX_TOKEN_BUDGETS[ResponseMode.SHORT], DEPTH_INSTRUCTIONS[ResponseMode.SHORT])

    return ModeConfig(ResponseMode.NORMAL, MAX_TOKEN_BUDGETS[ResponseMode.NORMAL], DEPTH_INSTRUCTIONS[ResponseMode.NORMAL])


def is_conversation_summary_prompt(message: str) -> bool:
    """Detects requests that ask to summarize or extract highlights from the active conversation."""
    clean = (message or "").strip().lower()
    conv_match = bool(re.search(
        r"\b(?:our|this|the|previous|prior)?\s*(?:conversation|chat|discussion|talk|messages?|interaction)\b"
        r"|\bwhat\s+we\s+(?:talked|discussed|covered|chatted)(?:\s+about)?\b",
        clean,
    ))
    summary_words = ("summar", "takeaway", "highlight", "recap", "points", "bullets", "overview", "briefing", "notes")
    return conv_match and any(w in clean for w in summary_words)


def is_followup_message(current_message: str, previous_message: Optional[str] = None) -> bool:
    """Checks whether the current message is a continuation of the previous turn."""
    if is_conversation_summary_prompt(current_message):
        return True
    text = (current_message or "").strip().lower()
    if _FOLLOWUP_RE.search(text):
        return True

    words = set(re.findall(r"\b[a-z]+\b", text))
    if words.intersection(FOLLOWUP_PRONOUNS):
        return True

    if previous_message:
        prev_words = set(re.findall(r"\b[a-z]{4,}\b", previous_message.lower()))
        if len(words.intersection(prev_words)) >= 2:
            return True

    return False


def _get_prior_user_message(history: List[Dict[str, str]], current_message: str) -> Optional[str]:
    """Extract the last user message from conversation history excluding the current message."""
    clean = (current_message or "").strip()
    for msg in reversed(history or []):
        if msg.get("role") == "user" and (msg.get("content") or "").strip() != clean:
            return (msg.get("content") or "").strip()
    return None


def isolate_context_if_needed(current_message: str, history: List[Dict[str, str]]) -> List[Dict[str, str]]:
    """Prunes unrelated prior conversation turns to avoid cross-topic bleeding."""
    clean_msg = (current_message or "").strip()
    if not history:
        return [{"role": "user", "content": clean_msg}]

    if is_conversation_summary_prompt(clean_msg):
        if history and history[-1].get("role") == "user" and (history[-1].get("content") or "").strip() == clean_msg:
            return history
        return history + [{"role": "user", "content": clean_msg}]

    prior_user_msg = _get_prior_user_message(history, clean_msg)
    if prior_user_msg and is_followup_message(clean_msg, prior_user_msg):
        if history and history[-1].get("role") == "user" and (history[-1].get("content") or "").strip() == clean_msg:
            return history
        return history + [{"role": "user", "content": clean_msg}]

    return [{"role": "user", "content": clean_msg}]


from enum import Enum
from functools import lru_cache

class QueryIntent(str, Enum):
    CHITCHAT = "chitchat"
    SUMMARY = "summary"
    MULTI_PART = "multi_part"
    FACTUAL = "factual"


_CHITCHAT_RE = re.compile(
    r"^(?:hi|hello|hey|good\s+(?:morning|afternoon|evening)|howdy|greetings|thank\s+you|thanks|bye|goodbye|see\s+you)[\s!.]*$"
    r"|^(?:who\s+are\s+you|what\s+is\s+your\s+name|what\s+can\s+you\s+do|how\s+are\s+you)[\s?.]*$",
    re.IGNORECASE,
)

_SUMMARY_QUERY_RE = re.compile(
    r"\b(?:summarize|summarise|summary|overview|key\s+points|tldr|gist|outline|main\s+topics)\b",
    re.IGNORECASE,
)

_MULTI_PART_RE = re.compile(
    r"\b(?:and\s+also|compare\s+.*(?:\bto\b|\bwith\b|\band\b)|difference\s+between|as\s+well\s+as)\b|\?.*\?",
    re.IGNORECASE,
)


def classify_query_intent(query: str) -> QueryIntent:
    """Classifies user queries to route between direct answer, summary, multi-query, or factual RAG."""
    q = (query or "").strip()
    if not q or _CHITCHAT_RE.match(q):
        return QueryIntent.CHITCHAT
    if _SUMMARY_QUERY_RE.search(q) and len(q.split()) <= 8:
        return QueryIntent.SUMMARY
    if _MULTI_PART_RE.search(q):
        return QueryIntent.MULTI_PART
    return QueryIntent.FACTUAL


def decompose_query(query: str) -> List[str]:
    """Decomposes complex multi-part queries into 2-3 focused search sub-queries."""
    q = (query or "").strip()
    if not q:
        return []
    parts = re.split(r"\band\s+also\b|\bas\s+well\s+as\b|\?\s*", q, flags=re.IGNORECASE)
    sub_queries = [p.strip() for p in parts if len(p.strip().split()) >= 2]
    return sub_queries if len(sub_queries) > 1 else [q]


@lru_cache(maxsize=256)
def _cached_llm_rewrite(user_query: str, last_context: str) -> str:
    from services.ollama_service import ollama_service
    prompt = (
        "You are a search query optimizer. Given the prior conversation context and the user's latest question, "
        "reformulate the question into a single, specific, self-contained search query. "
        "Resolve any pronouns (it, this, that, they, its) to the exact entities from prior context. "
        "Output ONLY the standalone search query without any explanation, markdown, or commentary.\n\n"
        f"Prior Context: {last_context}\n"
        f"User Question: {user_query}\n"
        "Standalone Query:"
    )
    try:
        rewritten = ollama_service.chat([{"role": "user", "content": prompt}])
        clean = (rewritten or "").strip().strip('"').strip("'")
        if clean and len(clean.split()) >= 2:
            return clean
    except Exception:
        pass
    return f"{last_context} {user_query}".strip()


def rewrite_rag_followup_query(current_message: str, history: List[Dict[str, str]], max_chars: int = 500) -> str:
    """History-aware query rewriting: reformulates follow-ups into self-contained search queries."""
    clean_msg = (current_message or "").strip()
    if not history:
        return clean_msg

    prior_user_msg = _get_prior_user_message(history, clean_msg)
    if not prior_user_msg or not is_followup_message(clean_msg, prior_user_msg):
        return clean_msg

    from config import settings
    if getattr(settings, "RAG_QUERY_REWRITE_ENABLED", True):
        # Extract last assistant turn or prior user turn as context
        last_context = prior_user_msg
        for h in reversed(history[:-1] if history else []):
            if h.get("role") in ("user", "assistant") and h.get("content"):
                last_context = h.get("content")[:200]
                break
        rewritten = _cached_llm_rewrite(clean_msg, last_context)
        if rewritten:
            # Preserve user's original query context to ensure exact lexical matches in BM25
            if clean_msg.lower() not in rewritten.lower():
                rewritten = f"{rewritten} {clean_msg}"
            return rewritten[: max(50, int(max_chars))]

    combined = f"{prior_user_msg} {clean_msg}".strip()
    return combined[: max(50, int(max_chars))]


def build_simple_chat_system_prompt(mode_config: ModeConfig, wants_hindi: bool = False) -> str:
    """Constructs a clean, direct Simple Chat system prompt."""
    base_prompt = (
        "You are an intelligent, helpful, and direct AI assistant.\n\n"
        "GUIDELINES:\n"
        "- Understand the user's question and intent, and answer directly based on what was asked.\n"
        "- Provide clear, accurate, and well-structured answers using clean Markdown.\n"
        "- Avoid unnecessary filler, conversational throat-clearing, or robotic self-introductions.\n"
        "- Adapt naturally to the requested format (such as code, bullet points, explanations, or concise answers).\n"
    )

    if mode_config and getattr(mode_config, "depth_instruction", None):
        base_prompt += f"\n{mode_config.depth_instruction}\n"

    if wants_hindi:
        base_prompt += "\nLANGUAGE: Respond in clear, natural Hindi (Devanagari script)."
    else:
        base_prompt += "\nLANGUAGE: Respond naturally in the same language the user uses."

    return base_prompt
