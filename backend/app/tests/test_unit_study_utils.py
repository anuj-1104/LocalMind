"""
Unit tests for Study Utilities (Flashcards & Quiz extraction, normalization, and deduplication).
"""

import pytest
from utils.study_utils import (
    clean_study_topic,
    extract_study_json,
    normalize_flashcard,
    generate_heuristic_flashcards,
    format_and_deduplicate_flashcards,
)


class TestStudyTopicCleaning:
    def test_strip_common_prefixes(self):
        assert clean_study_topic("Flashcards: Operating Systems") == "Operating Systems"
        assert clean_study_topic("Study Flashcards - Neural Networks") == "Neural Networks"
        assert clean_study_topic("Quiz: Binary Trees") == "Binary Trees"
        assert clean_study_topic("Key takeaways from: Thermodynamics") == "Thermodynamics"

    def test_clears_matching_context_name(self):
        assert clean_study_topic("Operating Systems", "Operating Systems") == ""
        assert clean_study_topic("DAA-Notes", "DAA-Notes.pdf") == ""
        assert clean_study_topic("document", "any_file.pdf") == ""
        assert clean_study_topic("workspace", "my_ws") == ""

    def test_preserves_valid_specific_topic(self):
        assert clean_study_topic("Page Replacement Algorithms", "OS-Notes.pdf") == "Page Replacement Algorithms"


class TestExtractStudyJson:
    def test_standard_json(self):
        raw = '{"flashcards": [{"front": "Q1", "back": "A1"}]}'
        result = extract_study_json(raw, "flashcards")
        assert len(result) == 1
        assert result[0]["front"] == "Q1"

    def test_markdown_fence(self):
        raw = '```json\n{"flashcards": [{"front": "Q1", "back": "A1"}]}\n```'
        result = extract_study_json(raw, "flashcards")
        assert len(result) == 1
        assert result[0]["front"] == "Q1"

    def test_alternative_root_keys(self):
        raw_cards = '{"cards": [{"front": "Q1", "back": "A1"}]}'
        assert len(extract_study_json(raw_cards, "flashcards")) == 1

        raw_items = '{"items": [{"front": "Q2", "back": "A2"}]}'
        assert len(extract_study_json(raw_items, "flashcards")) == 1

        raw_deck = '{"deck": [{"front": "Q3", "back": "A3"}]}'
        assert len(extract_study_json(raw_deck, "flashcards")) == 1

    def test_direct_array(self):
        raw = '[{"front": "Q1", "back": "A1"}, {"front": "Q2", "back": "A2"}]'
        result = extract_study_json(raw, "flashcards")
        assert len(result) == 2

    def test_trailing_comma_recovery(self):
        raw = '{"flashcards": [{"front": "Q1", "back": "A1",},]}'
        result = extract_study_json(raw, "flashcards")
        assert len(result) == 1
        assert result[0]["front"] == "Q1"

    def test_sliced_chatter_recovery(self):
        raw = 'Sure! Here are your cards:\n{"flashcards": [{"front": "Q1", "back": "A1"}]}\nHope this helps!'
        result = extract_study_json(raw, "flashcards")
        assert len(result) == 1
        assert result[0]["front"] == "Q1"

    def test_truncated_balanced_brace_recovery(self):
        raw = '{"flashcards": [{"front": "Q1", "back": "A1"}, {"front": "Q2", "back": "A2"}'  # missing closing brackets
        result = extract_study_json(raw, "flashcards")
        assert len(result) >= 1
        assert result[0]["front"] == "Q1"

    def test_order_agnostic_regex_recovery(self):
        raw = 'Unstructured text: {"back": "Answer text", "front": "Question text"} and more text'
        result = extract_study_json(raw, "flashcards")
        assert len(result) == 1
        assert result[0]["front"] == "Question text"
        assert result[0]["back"] == "Answer text"


class TestNormalizeFlashcard:
    def test_standard_keys(self):
        card = normalize_flashcard({"front": "What is Python?", "back": "A programming language.", "difficulty": "easy"}, 1)
        assert card["id"] == "1"
        assert card["front"] == "What is Python?"
        assert card["back"] == "A programming language."
        assert card["difficulty"] == "easy"

    def test_term_definition_keys(self):
        card = normalize_flashcard({"term": "Encapsulation", "definition": "Bundling data and methods."}, 2)
        assert card["id"] == "2"
        assert card["front"] == "Encapsulation"
        assert card["back"] == "Bundling data and methods."
        assert card["difficulty"] == "medium"

    def test_q_and_a_keys(self):
        card = normalize_flashcard({"q": "What is RAM?", "a": "Random Access Memory"}, 3)
        assert card["front"] == "What is RAM?"
        assert card["back"] == "Random Access Memory"

    def test_reject_bogus_placeholders(self):
        assert normalize_flashcard({"front": "Concept 1", "back": "See document for details."}, 1) is None
        assert normalize_flashcard({"front": "", "back": ""}, 1) is None


class TestHeuristicFlashcardGenerator:
    def test_definition_extraction(self):
        text = (
            "Cache memory is a high-speed memory that stores frequently accessed data. "
            "Paging refers to a memory management scheme that eliminates the need for contiguous allocation. "
            "A process is an active program under execution with its own address space."
        )
        cards = generate_heuristic_flashcards(text, count=3, fallback_title="Operating Systems")
        assert len(cards) >= 2
        fronts = [c["front"] for c in cards]
        assert any("cache memory" in f.lower() or "paging" in f.lower() or "process" in f.lower() for f in fronts)

    def test_bullet_point_extraction(self):
        text = (
            "- Virtual Memory: An abstraction that provides each process with large contiguous memory.\n"
            "- Deadlock: A situation where a set of processes are blocked because each is holding a resource."
        )
        cards = generate_heuristic_flashcards(text, count=2)
        assert len(cards) == 2
        assert "Virtual Memory" in cards[0]["front"] or "Deadlock" in cards[0]["front"]


class TestFormatAndDeduplicate:
    def test_deduplicates_repeated_questions(self):
        raw = [
            {"front": "What is CPU?", "back": "Central Processing Unit"},
            {"front": "what is cpu?", "back": "Central Processing Unit (Duplicate)"},
            {"front": "What is GPU?", "back": "Graphics Processing Unit"},
        ]
        result = format_and_deduplicate_flashcards(raw, target_count=3, source_text="", fallback_title="Hardware")
        assert len(result) == 2
        assert result[0]["front"] == "What is CPU?"
        assert result[1]["front"] == "What is GPU?"
        assert result[0]["id"] == "1"
        assert result[1]["id"] == "2"

    def test_tops_up_insufficient_cards_with_heuristics(self):
        raw = [
            {"front": "What is CPU?", "back": "Central Processing Unit"},
        ]
        source_text = (
            "An operating system is system software that manages computer hardware and software resources. "
            "A kernel is the computer program at the core of a computer's operating system. "
            "Device driver refers to a computer program that operates or controls a particular type of device."
        )
        result = format_and_deduplicate_flashcards(raw, target_count=3, source_text=source_text, fallback_title="OS")
        assert len(result) == 3
        assert result[0]["id"] == "1"
        assert result[1]["id"] == "2"
        assert result[2]["id"] == "3"
