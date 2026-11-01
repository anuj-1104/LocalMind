"""
Study Utilities for LocalMind AI.
Provides resilient topic cleaning, JSON array extraction, flashcard normalization,
deduplication, and heuristic fallback card generation for document and workspace study features.
"""

import json
import logging
import re
from typing import Any, Dict, List, Optional

logger = logging.getLogger("localmind.study_utils")


def clean_study_topic(topic: str, context_name: str = "") -> str:
    """
    Sanitize and clean study topics provided by mobile or web clients.
    Strips prompt prefixes (e.g. 'Flashcards:', 'Study Quiz for:') and clears
    topics that merely duplicate context/file/workspace names or generic terms.
    """
    if not topic:
        return ""
    t = topic.strip()
    # Strip common prefixes
    t = re.sub(
        r"^(?:study\s+flashcards?|flashcards?|quiz|quick\s+quiz|key\s+takeaways?\s+from|summary\s+of)\s*[:\-]?\s*",
        "",
        t,
        flags=re.IGNORECASE,
    ).strip()

    base_name = context_name.rsplit(".", 1)[0] if "." in context_name else context_name
    generic_terms = {
        "",
        "document",
        "workspace",
        "document & concept overview",
        "chat discussion",
        "study flashcards & quick quiz",
        "overview",
        context_name.lower().strip(),
        base_name.lower().strip(),
    }
    if t.lower().strip() in generic_terms:
        return ""
    return t


def extract_study_json(raw_text: str, root_key: str = "flashcards") -> List[dict]:
    """
    Extract JSON arrays from LLM output with multi-pass recovery.
    Handles:
    - Native JSON
    - Markdown fenced code blocks (```json ... ```)
    - Alternative root keys (cards, items, deck, etc.)
    - Direct arrays ([{...}])
    - Trailing commas before closing brackets
    - Sliced JSON objects / arrays
    - Truncated streams with balanced brace parsing
    - Order-agnostic key-value regex recovery
    """
    text = (raw_text or "").strip()
    if not text:
        return []

    # Strip markdown fences if present
    if "```json" in text:
        text = text.split("```json", 1)[1].split("```", 1)[0].strip()
    elif "```" in text:
        text = text.split("```", 1)[1].split("```", 1)[0].strip()

    def _resolve_array_from_dict(d: dict) -> Optional[List[dict]]:
        if not isinstance(d, dict):
            return None
        # Check target root_key
        if root_key in d and isinstance(d[root_key], list):
            return d[root_key]

        # Check common aliases
        aliases = {
            "flashcards": ["cards", "items", "deck", "study_cards", "questions", "data", "results", "flashcard_list"],
            "quiz": ["quiz", "questions", "items", "mcqs", "data", "results", "quiz_list"],
        }
        for alias in aliases.get(root_key, []):
            if alias in d and isinstance(d[alias], list):
                return d[alias]

        # Check any list of dicts in values
        for v in d.values():
            if isinstance(v, list) and (not v or isinstance(v[0], dict)):
                return v
        return None

    # Pass 1: Standard JSON parse
    try:
        data = json.loads(text)
        if isinstance(data, list):
            return data
        res = _resolve_array_from_dict(data)
        if res is not None:
            return res
    except Exception:
        pass

    # Pass 2: Clean trailing commas
    clean = re.sub(r',\s*([\]}])', r'\1', text)
    try:
        data = json.loads(clean)
        if isinstance(data, list):
            return data
        res = _resolve_array_from_dict(data)
        if res is not None:
            return res
    except Exception:
        pass

    # Pass 3: Sliced object search
    s_obj = clean.find("{")
    e_obj = clean.rfind("}")
    if s_obj != -1 and e_obj > s_obj:
        try:
            data = json.loads(clean[s_obj:e_obj + 1])
            res = _resolve_array_from_dict(data)
            if res is not None:
                return res
        except Exception:
            pass

    # Pass 4: Sliced array search
    s_arr = clean.find("[")
    e_arr = clean.rfind("]")
    if s_arr != -1 and e_arr > s_arr:
        try:
            data = json.loads(clean[s_arr:e_arr + 1])
            if isinstance(data, list):
                return data
        except Exception:
            pass

    # Pass 5: Balanced brace item parser for truncated outputs
    extracted_items = []
    i = 0
    n = len(text)
    while i < n:
        if text[i] == '{':
            depth = 0
            start = i
            in_str = False
            esc = False
            for j in range(start, n):
                ch = text[j]
                if esc:
                    esc = False
                    continue
                if ch == '\\':
                    esc = True
                    continue
                if ch == '"':
                    in_str = not in_str
                    continue
                if not in_str:
                    if ch == '{':
                        depth += 1
                    elif ch == '}':
                        depth -= 1
                        if depth == 0:
                            candidate = text[start:j + 1]
                            try:
                                item = json.loads(candidate)
                                if isinstance(item, dict):
                                    extracted_items.append(item)
                            except Exception:
                                pass
                            i = j
                            break
        i += 1

    if extracted_items:
        return extracted_items

    # Pass 6: Order-agnostic Regex recovery
    if root_key == "flashcards":
        card_re = re.compile(
            r'\{[^{}]*?"(?:front|question|term|prompt|concept)"\s*:\s*"((?:\\.|[^"\\])+)"[^{}]*?"(?:back|answer|definition|explanation|response)"\s*:\s*"((?:\\.|[^"\\])+)"[^{}]*?\}',
            re.DOTALL | re.IGNORECASE,
        )
        items = []
        for m in card_re.finditer(text):
            f, b = m.group(1).replace('\\"', '"').strip(), m.group(2).replace('\\"', '"').strip()
            if f and b:
                items.append({"front": f, "back": b, "difficulty": "medium"})

        if not items:
            # Reversed key order: back first, then front
            rev_re = re.compile(
                r'\{[^{}]*?"(?:back|answer|definition|explanation|response)"\s*:\s*"((?:\\.|[^"\\])+)"[^{}]*?"(?:front|question|term|prompt|concept)"\s*:\s*"((?:\\.|[^"\\])+)"[^{}]*?\}',
                re.DOTALL | re.IGNORECASE,
            )
            for m in rev_re.finditer(text):
                b, f = m.group(1).replace('\\"', '"').strip(), m.group(2).replace('\\"', '"').strip()
                if f and b:
                    items.append({"front": f, "back": b, "difficulty": "medium"})

        if items:
            return items

    elif root_key == "quiz":
        q_re = re.compile(
            r'\{[^{}]*?"question"\s*:\s*"((?:\\.|[^"\\])+)"[^{}]*?"options"\s*:\s*\[(.*?)\][^{}]*?(?:"correct_answer_index"\s*:\s*(\d+))?[^{}]*?\}',
            re.DOTALL,
        )
        items = []
        for m in q_re.finditer(text):
            q_text = m.group(1).replace('\\"', '"').strip()
            opts_raw = m.group(2)
            c_idx = int(m.group(3)) if m.group(3) else 0
            opts = [o.strip(' "\'') for o in opts_raw.split(',') if o.strip(' "\'')]
            if q_text and len(opts) >= 2:
                items.append({
                    "question": q_text,
                    "options": opts,
                    "correct_answer_index": c_idx,
                    "explanation": "Derived directly from document context.",
                })
        if items:
            return items

    return []


def normalize_flashcard(item: Any, index: int) -> Optional[Dict[str, str]]:
    """
    Extract front, back, and difficulty from arbitrary semantic dictionary keys.
    Maps:
      front candidates: front, question, term, prompt, concept, title, q, header, key, name
      back candidates: back, answer, definition, explanation, response, meaning, content, a, summary, desc
    """
    if not isinstance(item, dict):
        return None

    front_keys = ["front", "question", "term", "prompt", "concept", "title", "q", "header", "key", "name"]
    back_keys = ["back", "answer", "definition", "explanation", "response", "meaning", "content", "a", "summary", "val", "desc", "details"]

    front = ""
    for k in front_keys:
        if k in item and item[k] is not None:
            val = str(item[k]).strip()
            if val:
                front = val
                break

    back = ""
    for k in back_keys:
        if k in item and item[k] is not None:
            val = str(item[k]).strip()
            if val:
                back = val
                break

    # If front/back were not matched by candidate keys, take first two string values
    if (not front or not back) and len(item) >= 2:
        str_vals = [str(v).strip() for v in item.values() if isinstance(v, (str, int, float)) and str(v).strip()]
        if len(str_vals) >= 2:
            if not front:
                front = str_vals[0]
            if not back:
                back = str_vals[1]

    # Validate non-triviality
    invalid_fronts = {"concept 1", "concept 2", "concept", "front", "question", "term", "q", ""}
    invalid_backs = {"see document for details.", "back", "answer", "definition", "a", "...", ""}
    if front.lower() in invalid_fronts or back.lower() in invalid_backs:
        return None

    # Difficulty
    raw_diff = str(item.get("difficulty") or "medium").lower().strip()
    difficulty = raw_diff if raw_diff in {"easy", "medium", "hard"} else "medium"

    return {
        "id": str(index),
        "front": front,
        "back": back,
        "difficulty": difficulty,
    }


def generate_heuristic_flashcards(text: str, count: int, fallback_title: str = "Document") -> List[Dict[str, str]]:
    """
    Intelligent NLP-heuristic fallback card generator.
    Extracts key definition sentences and concepts from text when model generation fails.
    """
    if not text:
        return []

    # Clean text into sentences
    sentences = re.split(r'(?<=[.!?])\s+', text)
    sentences = [s.strip() for s in sentences if len(s.strip()) >= 30 and len(s.strip()) <= 300]

    cards: List[Dict[str, str]] = []
    seen_fronts = set()

    # Pattern A: Definition structures ("X is a/an Y...", "X refers to Y...", "X defines Y...")
    def_re = re.compile(
        r'^(?:[A-Z0-9_\-\s]{2,40})\s+(?:is\s+(?:a|an|the)|are\s+(?:a|an|the)?|refers\s+to|is\s+defined\s+as|represents|means)\s+.*',
        re.IGNORECASE,
    )

    for s in sentences:
        if def_re.match(s):
            # Extract concept term before verb
            parts = re.split(r'\s+(?:is\s+(?:a|an|the)?|are\s+(?:a|an|the)?|refers\s+to|is\s+defined\s+as|represents|means)\s+', s, maxsplit=1, flags=re.IGNORECASE)
            if len(parts) == 2:
                term = parts[0].strip(" -*•#:")
                explanation = parts[1].strip()
                if 2 <= len(term.split()) <= 6 and len(term) >= 3:
                    q = f"What is {term}?"
                    norm_q = q.lower()
                    if norm_q not in seen_fronts:
                        seen_fronts.add(norm_q)
                        cards.append({
                            "id": str(len(cards) + 1),
                            "front": q,
                            "back": f"{term} is {explanation}" if not explanation.lower().startswith(term.lower()) else explanation,
                            "difficulty": "medium",
                        })
                        if len(cards) >= count:
                            return cards

    # Pattern B: Bullet points ("- Term: Definition")
    bullet_re = re.compile(r'[-*•]\s*([A-Za-z0-9_\-\s]{2,40}):\s*(.{20,})')
    for m in bullet_re.finditer(text):
        term = m.group(1).strip()
        explanation = m.group(2).strip()
        if 1 <= len(term.split()) <= 6:
            q = f"What is {term}?"
            norm_q = q.lower()
            if norm_q not in seen_fronts:
                seen_fronts.add(norm_q)
                cards.append({
                    "id": str(len(cards) + 1),
                    "front": q,
                    "back": explanation,
                    "difficulty": "easy",
                })
                if len(cards) >= count:
                    return cards

    # Pattern C: Key topical facts from informative sentences
    for s in sentences:
        if any(kw in s.lower() for kw in ["important", "primary", "function", "key", "purpose", "method", "core", "mechanism"]):
            q = f"Key concept in {fallback_title}: What is significant here?"
            norm_q = s[:40].lower()
            if norm_q not in seen_fronts:
                seen_fronts.add(norm_q)
                cards.append({
                    "id": str(len(cards) + 1),
                    "front": f"What is a key principle regarding {fallback_title}?",
                    "back": s,
                    "difficulty": "medium",
                })
                if len(cards) >= count:
                    return cards

    # Pattern D: Final fallback to top clean sentences
    for s in sentences:
        if len(cards) >= count:
            break
        norm_q = s[:40].lower()
        if norm_q not in seen_fronts:
            seen_fronts.add(norm_q)
            cards.append({
                "id": str(len(cards) + 1),
                "front": f"Key concept from {fallback_title} (Part {len(cards) + 1})",
                "back": s,
                "difficulty": "easy",
            })

    return cards[:count]


def format_and_deduplicate_flashcards(
    raw_cards: List[dict],
    target_count: int,
    source_text: str = "",
    fallback_title: str = "Document",
) -> List[Dict[str, str]]:
    """
    Normalize, deduplicate, and validate flashcards against target count.
    If valid cards are fewer than target_count, tops up using heuristic generation.
    """
    valid_cards: List[Dict[str, str]] = []
    seen_fronts = set()

    for c in raw_cards:
        norm = normalize_flashcard(c, len(valid_cards) + 1)
        if not norm:
            continue
        # Deduplication key: lowercase alphanumeric front
        dedup_key = re.sub(r'[^a-z0-9]', '', norm["front"].lower())
        if dedup_key in seen_fronts:
            continue
        seen_fronts.add(dedup_key)
        valid_cards.append(norm)
        if len(valid_cards) >= target_count:
            break

    # If count is insufficient, top up with heuristic cards
    if len(valid_cards) < target_count and source_text:
        needed = target_count - len(valid_cards)
        heuristic_cards = generate_heuristic_flashcards(source_text, count=needed * 2, fallback_title=fallback_title)
        for hc in heuristic_cards:
            dedup_key = re.sub(r'[^a-z0-9]', '', hc["front"].lower())
            if dedup_key in seen_fronts:
                continue
            seen_fronts.add(dedup_key)
            valid_cards.append(hc)
            if len(valid_cards) >= target_count:
                break

    # Re-index IDs sequentially
    for i, c in enumerate(valid_cards, 1):
        c["id"] = str(i)

    return valid_cards[:target_count]
