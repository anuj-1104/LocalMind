from routers.chat_router import (
    _looks_like_document_list_request,
    _looks_like_greeting,
    _looks_like_summary,
)
from routers.workspace_router import (
    _looks_like_document_list_request as workspace_document_list_request,
)


def test_summary_detection_rejects_general_questions():
    assert _looks_like_summary("summarize my workspace") is True
    assert _looks_like_summary("give me a summary of this workspace") is True
    assert _looks_like_summary("what is in my workspace") is False
    assert _looks_like_summary("how do I organize this project") is False


def test_document_list_detection_is_specific():
    assert _looks_like_document_list_request("show me all documents in this workspace") is True
    assert _looks_like_document_list_request("which files are attached") is True
    assert _looks_like_document_list_request("explain the document about authentication") is False
    assert _looks_like_document_list_request("what is the key idea in this file") is False
    assert _looks_like_document_list_request("which file contains the authentication setup?") is False
    assert workspace_document_list_request("which file contains the authentication setup?") is False
    assert workspace_document_list_request("show me all documents in this workspace") is True


def test_greeting_detection_avoids_misclassifying_real_questions():
    assert _looks_like_greeting("hello") is True
    assert _looks_like_greeting("good morning") is True
    assert _looks_like_greeting("what can you do") is True
    assert _looks_like_greeting("hi can you summarize this workspace") is False
    assert _looks_like_greeting("hello, can you explain the architecture?") is False
