import os
import tempfile
import pytest
from services.document_service import _clean_text, extract_text


class TestDocumentServiceUnit:
    """Unit tests for document text cleaning and file extraction utilities."""

    def test_clean_text_removes_zero_width_and_non_printable(self):
        # Text containing zero-width spaces \u200b, \ufeff, and non-printable control chars \x00, \x07
        raw = "Clean\u200bThis\ufeffText\x00Now\x07!"
        cleaned = _clean_text(raw)
        assert "\u200b" not in cleaned
        assert "\ufeff" not in cleaned
        assert "\x00" not in cleaned
        assert "\x07" not in cleaned
        assert "CleanThisTextNow!" in cleaned

    def test_clean_text_spaced_uppercase_runs(self):
        # Common artifact from PDF letter-spacing tracking
        raw = "The student graduated from I I T K H A R A G P U R with honors."
        cleaned = _clean_text(raw)
        assert "IITKHARAGPUR" in cleaned
        assert "I I T K H A R A G P U R" not in cleaned

    def test_clean_text_normalizes_horizontal_whitespace(self):
        raw = "Word1    \t   Word2     Word3"
        cleaned = _clean_text(raw)
        assert cleaned == "Word1 Word2 Word3"

    def test_clean_text_collapses_multiple_blank_lines(self):
        raw = "Paragraph 1\n\n\n\n\n\nParagraph 2"
        cleaned = _clean_text(raw)
        # Should not have more than 2 consecutive blank lines
        assert "\n\n\n\n" not in cleaned
        assert "Paragraph 1" in cleaned
        assert "Paragraph 2" in cleaned

    def test_clean_text_empty_input(self):
        assert _clean_text("") == ""
        assert _clean_text(None) == ""

    def test_extract_text_txt_and_md(self):
        content = "LocalMind AI Sovereign Assistant\n\nRunning fully local."
        with tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False, encoding="utf-8") as f:
            f.write(content)
            temp_path = f.name

        try:
            extracted = extract_text(temp_path, "txt")
            assert "LocalMind AI Sovereign Assistant" in extracted
            assert "Running fully local." in extracted

            extracted_md = extract_text(temp_path, "md")
            assert "LocalMind AI" in extracted_md
        finally:
            if os.path.exists(temp_path):
                os.remove(temp_path)

    def test_extract_text_unsupported_file_type(self):
        with pytest.raises(ValueError) as exc:
            extract_text("some_file.exe", "exe")
        assert "Unsupported file type" in str(exc.value)
