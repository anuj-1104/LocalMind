import logging
import re

logger = logging.getLogger("localmind")

try:
    import pymupdf
except Exception:
    pymupdf = None

try:
    import pypdf
except Exception:
    pypdf = None

try:
    import docx
except Exception:
    docx = None


def _clean_text(text: str) -> str:
    """
    Clean raw extracted text:
    1. Remove zero-width and non-printable characters.
    2. Collapse 'spaced single-character' runs (e.g. 'I I T K H A R A G P U R' -> 'IITKHARAGPUR').
       Also handles mixed-case patterns like 'P O S T G R A D U AT E' -> 'POSTGRADUATE'.
       This is a common artifact from PDF fonts with tracked letter spacing.
    3. Normalize whitespace (multiple spaces/tabs -> single space, preserve newlines).
    """
    if not text:
        return ""
    # Remove zero-width characters and non-printable characters
    text = re.sub(r"[\u200b\u200c\u200d\u2060\ufeff\ufffd\x00-\x08\x0b\x0c\x0e-\x1f]", "", text)

    # Fix spaced single-char runs on a word-by-word basis within each line.
    # Strategy: scan each line; if ≥60% of whitespace-separated tokens are ≤2 chars
    # AND the line is mostly uppercase letters, collapse all tokens into one word.
    def _fix_spaced_line(line: str) -> str:
        # Don't touch Markdown table rows or page break markers
        trimmed = line.strip()
        if (trimmed.startswith("|") and trimmed.endswith("|")) or trimmed.startswith("<<<PAGE_BREAK:"):
            return line

        tokens = line.split(" ")
        if len(tokens) < 4:
            return line
        short = sum(1 for t in tokens if 0 < len(t) <= 2 and t.isupper())
        ratio = short / len(tokens)
        if ratio >= 0.55:
            # Collapse the entire line — it's a spaced-character artifact
            return "".join(tokens)
        # Also fix isolated spaced-uppercase runs within normal text using regex
        # e.g. "This is I I T K H A R A G P U R university" -> "This is IITKHARAGPUR university"
        fixed = re.sub(
            r"(?<!\w)((?:[A-Z0-9]{1,2} ){2,}[A-Z0-9]{1,2})(?!\w)",
            lambda m: m.group(0).replace(" ", ""),
            line,
        )
        return fixed

    lines = text.split("\n")
    lines = [_fix_spaced_line(line) for line in lines]

    # Normalize horizontal whitespace (tabs, multiple spaces -> single space)
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in lines]

    # Collapse runs of blank lines > 2 (reduce header/footer noise)
    cleaned_lines: list[str] = []
    blank_count = 0
    for line in lines:
        if not line:
            blank_count += 1
            if blank_count <= 2:
                cleaned_lines.append(line)
        else:
            blank_count = 0
            cleaned_lines.append(line)

    return "\n".join(cleaned_lines).strip()


def extract_text_from_pdf(path: str) -> str:
    raw = ""
    if pymupdf is not None:
        try:
            text_parts = []
            with pymupdf.open(path) as pdf:
                for page_idx, page in enumerate(pdf, start=1):
                    # Layout-aware extraction: check for structured tables
                    table_markdowns = []
                    try:
                        if hasattr(page, "find_tables"):
                            tabs = page.find_tables()
                            if tabs and hasattr(tabs, "tables") and tabs.tables:
                                for tab in tabs.tables:
                                    if hasattr(tab, "to_markdown"):
                                        md = tab.to_markdown()
                                        if md and md.strip():
                                            table_markdowns.append(md.strip())
                    except Exception as tab_err:
                        logger.debug("Table extraction error on page %d: %s", page_idx, tab_err)

                    # Standard page text
                    page_text = page.get_text("text") or ""
                    combined_page = page_text.strip()
                    if table_markdowns:
                        combined_page = (
                            combined_page + "\n\n" + "\n\n".join(table_markdowns)
                        ).strip()

                    if combined_page:
                        text_parts.append(f"<<<PAGE_BREAK: {page_idx}>>>\n{combined_page}")
            raw = "\n\n".join(text_parts)
        except Exception:
            raw = ""

    # Fallback: pypdf
    if not raw.strip() and pypdf is not None:
        try:
            reader = pypdf.PdfReader(path)
            text_parts = []
            for page_idx, page in enumerate(reader.pages, start=1):
                page_text = page.extract_text() or ""
                if page_text.strip():
                    text_parts.append(f"<<<PAGE_BREAK: {page_idx}>>>\n{page_text}")
            raw = "\n\n".join(text_parts)
        except Exception:
            raw = ""

    return _clean_text(raw)


def _format_docx_table(table) -> str:
    """Format a python-docx Table object as a clean Markdown table with preserved row/column structure."""
    rows_data: list[list[str]] = []
    for row in table.rows:
        row_cells = []
        for cell in row.cells:
            cell_text = " ".join(cell.text.split())
            # Escape pipes inside cell text to maintain valid markdown table syntax
            cell_text = cell_text.replace("|", "\\|")
            row_cells.append(cell_text)
        rows_data.append(row_cells)

    if not rows_data:
        return ""

    max_cols = max(len(r) for r in rows_data)
    if max_cols == 0:
        return ""

    lines = []
    header = rows_data[0]
    padded_header = header + [""] * (max_cols - len(header))
    display_header = [col if col.strip() else f"Col {idx+1}" for idx, col in enumerate(padded_header)]
    lines.append("| " + " | ".join(display_header) + " |")
    lines.append("| " + " | ".join(["---"] * max_cols) + " |")

    for row in rows_data[1:]:
        padded = row + [""] * (max_cols - len(row))
        lines.append("| " + " | ".join(padded) + " |")

    return "\n" + "\n".join(lines) + "\n"


def extract_text_from_docx(path: str) -> str:
    raw = ""
    if docx is not None:
        try:
            from docx.text.paragraph import Paragraph
            from docx.table import Table

            document = docx.Document(path)
            content_parts: list[str] = []

            for child in document.element.body:
                if child.tag.endswith("p"):
                    p = Paragraph(child, document)
                    text = p.text.strip()
                    if text:
                        content_parts.append(text)
                elif child.tag.endswith("tbl"):
                    t = Table(child, document)
                    table_md = _format_docx_table(t)
                    if table_md.strip():
                        content_parts.append(table_md.strip())

            raw = "\n\n".join(content_parts)
            if not raw.strip():
                para_text = "\n".join(p.text for p in document.paragraphs if p.text.strip())
                tbl_text = "\n\n".join(_format_docx_table(t) for t in document.tables)
                raw = f"{para_text}\n\n{tbl_text}".strip()
        except Exception:
            raw = ""

    if not raw.strip():
        import zipfile
        import xml.etree.ElementTree as ET
        try:
            with zipfile.ZipFile(path) as z:
                xml_content = z.read("word/document.xml")
                tree = ET.fromstring(xml_content)
                ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
                parts = []
                for elem in tree.iter():
                    if elem.tag.endswith("}p"):
                        p_text = "".join(node.text for node in elem.iter() if node.text and node.tag.endswith("}t"))
                        if p_text.strip():
                            parts.append(p_text.strip())
                    elif elem.tag.endswith("}tbl"):
                        tbl_rows = []
                        for tr in elem.findall(".//w:tr", ns):
                            row_cells = []
                            for tc in tr.findall(".//w:tc", ns):
                                cell_text = "".join(node.text for node in tc.iter() if node.text and node.tag.endswith("}t"))
                                row_cells.append(" ".join(cell_text.split()))
                            if row_cells:
                                tbl_rows.append(row_cells)
                        if tbl_rows:
                            max_cols = max(len(r) for r in tbl_rows)
                            if max_cols > 0:
                                hdr = tbl_rows[0] + [""] * (max_cols - len(tbl_rows[0]))
                                hdr_line = "| " + " | ".join(c if c.strip() else f"Col {i+1}" for i, c in enumerate(hdr)) + " |"
                                sep_line = "| " + " | ".join(["---"] * max_cols) + " |"
                                data_lines = ["| " + " | ".join(r + [""] * (max_cols - len(r))) + " |" for r in tbl_rows[1:]]
                                parts.append("\n".join([hdr_line, sep_line] + data_lines))
                raw = "\n\n".join(parts)
        except Exception:
            raw = ""
    return _clean_text(raw)


def extract_text_from_txt(path: str) -> str:
    with open(path, "r", encoding="utf-8", errors="ignore") as f:
        raw = f.read()
    return _clean_text(raw)


def extract_text(path: str, file_type: str) -> str:
    file_type = file_type.lower().lstrip(".")
    if file_type == "pdf":
        return extract_text_from_pdf(path)
    if file_type == "docx":
        return extract_text_from_docx(path)
    if file_type in ("txt", "csv", "md"):
        return extract_text_from_txt(path)
    raise ValueError(f"Unsupported file type: {file_type}")
