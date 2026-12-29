from services.chat_policy_service import (
    ResponseMode,
    classify_response_mode,
    is_followup_message,
    isolate_context_if_needed,
    build_simple_chat_system_prompt,
)


class TestChatPolicyUnit:
    """Unit tests for chat response mode classification and conversation context isolation."""

    def test_response_mode_short(self):
        prompts = [
            "give me a short answer: what is entropy?",
            "explain photosynthesis in one sentence",
            "define gravity. just the definition",
            "what is inflation? keep it brief",
            "TL;DR of the Renaissance",
            "Hello there, good morning!",
            "What is 25 * 4?",
        ]
        for p in prompts:
            cfg = classify_response_mode(p)
            assert cfg.mode == ResponseMode.SHORT, f"Failed for prompt: {p}"
            assert cfg.max_tokens == 512

    def test_response_mode_detailed(self):
        prompts = [
            "Explain the theory of general relativity in detail",
            "Provide a comprehensive breakdown of the French Revolution",
            "Deep dive into how neural networks learn via backpropagation",
            "Explain thoroughly all aspects of plate tectonics",
        ]
        for p in prompts:
            cfg = classify_response_mode(p)
            assert cfg.mode == ResponseMode.DETAILED, f"Failed for prompt: {p}"
            assert cfg.max_tokens == 2048

    def test_response_mode_code(self):
        prompts = [
            "Write a python function to check if a word is an anagram",
            "Give me a SQL query to find the second highest salary",
            "How to implement binary search in C++?",
            "Show me a regex for validating email addresses",
            "Debug this code snippet: def add(a, b): return a - b",
        ]
        for p in prompts:
            cfg = classify_response_mode(p)
            assert cfg.mode == ResponseMode.CODE, f"Failed for prompt: {p}"
            assert cfg.max_tokens == 1536

    def test_response_mode_structured(self):
        prompts = [
            "Compare SQL vs NoSQL databases",
            "What are the differences between mitosis and meiosis?",
            "List 5 major renewable energy sources",
            "Step by step guide to baking sourdough bread",
            "What is the procedure for CPR?",
        ]
        for p in prompts:
            cfg = classify_response_mode(p)
            assert cfg.mode == ResponseMode.STRUCTURED, f"Failed for prompt: {p}"

    def test_response_mode_normal(self):
        prompts = [
            "How does a microwave heat food?",
            "Why do leaves change color in autumn?",
            "What causes ocean tides to rise and fall?",
        ]
        for p in prompts:
            cfg = classify_response_mode(p)
            assert cfg.mode == ResponseMode.NORMAL, f"Failed for prompt: {p}"
            assert cfg.max_tokens == 1024

    def test_is_followup_message_heuristics(self):
        followups = [
            "Why is that?",
            "Can you explain more about it?",
            "What about that?",
            "How does this relate to that?",
            "Give an example of this",
        ]
        for f in followups:
            assert is_followup_message(f) is True, f"Failed to detect followup: {f}"

        independent = [
            "What is the capital of France?",
            "Write a python function for fibonacci numbers",
            "Tell me about the history of the Apollo program",
        ]
        for i in independent:
            assert is_followup_message(i) is False, f"Falsely marked as followup: {i}"

    def test_isolate_context_if_needed(self):
        history = [
            {"role": "user", "content": "How does photosynthesis work?"},
            {"role": "assistant", "content": "Photosynthesis converts light into chemical energy..."},
            {"role": "user", "content": "What about cellular respiration?"},
            {"role": "assistant", "content": "Respiration breaks down glucose..."},
        ]

        # Independent message -> should isolate context (truncate/reset)
        new_topic = "Write a rust function to parse JSON"
        isolated = isolate_context_if_needed(new_topic, history)
        assert len(isolated) < len(history)
        assert isolated[0]["content"] == new_topic

        # Follow-up message -> should retain history
        followup = "Can you give me an equation for that?"
        kept = isolate_context_if_needed(followup, history)
        assert len(kept) > 1
        assert any(msg["content"] == followup for msg in kept)

    def test_build_simple_chat_system_prompt_contains_rules(self):
        cfg = classify_response_mode("Explain binary search in python")
        prompt = build_simple_chat_system_prompt(cfg)
        assert isinstance(prompt, str)
        assert len(prompt) > 50
        assert "SAFETY" in prompt or "POLICY" in prompt or "GUIDELINES" in prompt or "CODE" in prompt
