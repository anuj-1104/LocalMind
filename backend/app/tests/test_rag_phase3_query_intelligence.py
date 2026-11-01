import pytest
from services.chat_policy_service import (
    classify_query_intent,
    decompose_query,
    rewrite_rag_followup_query,
    QueryIntent,
)


def test_query_intent_classification():
    # Chitchat
    assert classify_query_intent("Hello!") == QueryIntent.CHITCHAT
    assert classify_query_intent("thank you") == QueryIntent.CHITCHAT
    assert classify_query_intent("Who are you?") == QueryIntent.CHITCHAT

    # Summary
    assert classify_query_intent("Summarize this document") == QueryIntent.SUMMARY
    assert classify_query_intent("Give me an overview") == QueryIntent.SUMMARY

    # Multi-part
    assert classify_query_intent("What is SQLite and also explain FAISS?") == QueryIntent.MULTI_PART
    assert classify_query_intent("Compare JWT to OAuth2?") == QueryIntent.MULTI_PART

    # Factual
    assert classify_query_intent("What is the token limit of the embedding model?") == QueryIntent.FACTUAL


def test_query_decomposition():
    q = "What is the vector dimension and also what is the maximum chunk size?"
    sub = decompose_query(q)
    assert len(sub) == 2
    assert "vector dimension" in sub[0].lower()
    assert "chunk size" in sub[1].lower()


def test_followup_rewriting_without_history():
    # If no history, message returned intact
    msg = "How does it work?"
    assert rewrite_rag_followup_query(msg, []) == msg


def test_followup_rewriting_with_history():
    history = [
        {"role": "user", "content": "Tell me about the SQLite database backups."},
        {"role": "assistant", "content": "LocalMind uses sqlite3 backup API to snapshot WAL mode databases."},
    ]
    followup = "Where are they stored?"
    rewritten = rewrite_rag_followup_query(followup, history)
    # Must incorporate context
    assert len(rewritten) > len(followup)
