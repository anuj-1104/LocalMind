from unittest.mock import MagicMock, patch
from services.ollama_service import ollama_service


def test_ollama_stream_closes_response_on_early_break():
    """
    Reproduces STREAM-01:
    When a consumer breaks early from chat_stream (or client disconnects),
    the underlying HTTP response must be closed via response.close() in a finally block.
    """
    mock_response = MagicMock()
    mock_response.status_code = 200
    mock_response.iter_lines.return_value = [
        b'{"message": {"content": "token1"}, "done": false}',
        b'{"message": {"content": "token2"}, "done": false}',
        b'{"message": {"content": "token3"}, "done": true}',
    ]

    mock_session = MagicMock()
    mock_session.post.return_value = mock_response

    with patch("services.ollama_service.get_ollama_session", return_value=mock_session), \
         patch.object(ollama_service, "is_running", return_value=True):

        gen = ollama_service.chat_stream([{"role": "user", "content": "hi"}])
        
        # Consume only 1 token and break
        first_token = next(gen)
        assert first_token == "token1"
        
        # Simulate generator exit (client disconnect or early termination)
        gen.close()

        # The underlying HTTP connection MUST have been closed
        assert mock_response.close.called, "mock_response.close() was NOT called on generator close!"


def test_ollama_stream_closes_response_on_full_consumption():
    """
    Verify that response is also closed when consumed to completion.
    """
    mock_response = MagicMock()
    mock_response.status_code = 200
    mock_response.iter_lines.return_value = [
        b'{"message": {"content": "token1"}, "done": false}',
        b'{"message": {"content": ""}, "done": true}',
    ]

    mock_session = MagicMock()
    mock_session.post.return_value = mock_response

    with patch("services.ollama_service.get_ollama_session", return_value=mock_session), \
         patch.object(ollama_service, "is_running", return_value=True):

        tokens = list(ollama_service.chat_stream([{"role": "user", "content": "hi"}]))
        assert tokens == ["token1"]
        assert mock_response.close.called, "mock_response.close() was NOT called on full stream completion!"
