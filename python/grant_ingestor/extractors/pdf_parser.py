"""
PDF Parser — Uses Docling to convert NOFO/RFP PDFs to structured text.
Wraps the existing solicitation_parser.py logic.
"""

import os
import re
import tempfile
from typing import Optional
from ..config import get_logger

logger = get_logger("extractor.pdf_parser")

# Try importing Docling
try:
    from docling.document_converter import DocumentConverter
    HAS_DOCLING = True
except Exception:
    HAS_DOCLING = False
    logger.debug("Docling not available — PDF parsing will be limited (check Python/torchvision compat)")

# Try importing BS4 for HTML handling
try:
    from bs4 import BeautifulSoup
    HAS_BS4 = True
except Exception:
    HAS_BS4 = False

# Section heading keywords for slicing NOFO sections
SECTION_KEYWORDS = {
    "required_documents": [
        "required documents", "application contents", "submission requirements",
        "application components", "what to submit", "application package",
    ],
    "eligibility": [
        "eligible applicants", "eligibility", "who may apply", "who can apply",
        "applicant eligibility", "eligible organizations",
    ],
    "evaluation_criteria": [
        "evaluation criteria", "review criteria", "scoring criteria",
        "selection criteria", "merit review", "review process",
    ],
    "budget_info": [
        "budget", "funding amount", "award amounts", "financial",
        "cost sharing", "matching funds",
    ],
    "key_dates": [
        "key dates", "important dates", "deadlines", "timeline",
        "submission deadline", "application deadline",
    ],
    "program_description": [
        "program description", "program overview", "purpose",
        "program objectives", "funding opportunity description",
    ],
}


def _is_pdf_url(url: str, resp=None) -> bool:
    """
    Determine if a URL points to a PDF.
    Checks URL extension first, then Content-Type header if ambiguous.
    """
    path = url.lower().split("?")[0]  # Strip query params
    if path.endswith(".pdf"):
        return True
    if resp is not None:
        ct = resp.headers.get("Content-Type", "").lower()
        return "pdf" in ct
    return False


class PDFParser:

    """
    Downloads and parses NOFO/RFP PDFs using Docling.
    Falls back to basic text extraction if Docling is unavailable.
    """

    def __init__(self, cache_dir: Optional[str] = None):
        self.cache_dir = cache_dir or os.path.join(tempfile.gettempdir(), "grant_nofos")
        os.makedirs(self.cache_dir, exist_ok=True)
        self._converter = None

    @property
    def converter(self):
        """Lazy-load the Docling DocumentConverter."""
        if self._converter is None and HAS_DOCLING:
            self._converter = DocumentConverter()
        return self._converter

    def parse_pdf_url(self, pdf_url: str) -> dict:
        """
        Download and parse a PDF from URL.

        Returns dict with:
            markdown: Full document as markdown
            sections: Dict of extracted sections
            parse_success: bool
            parse_error: Optional error message
        """
        result = {
            "markdown": "",
            "sections": {},
            "parse_success": False,
            "parse_error": None,
        }

        if not HAS_DOCLING:
            result["parse_error"] = "Docling not installed"
            return result

        try:
            # Docling can handle URLs directly
            conversion = self.converter.convert(pdf_url)
            markdown = conversion.document.export_to_markdown()

            if not markdown or len(markdown.strip()) < 100:
                result["parse_error"] = "Docling returned minimal content"
                return result

            result["markdown"] = markdown
            result["parse_success"] = True

            # Extract sections
            for section_key in SECTION_KEYWORDS:
                section_text = self._extract_section(markdown, section_key)
                if section_text:
                    result["sections"][section_key] = section_text

            logger.info(f"Parsed PDF ({len(markdown)} chars, {len(result['sections'])} sections)")
            return result

        except Exception as e:
            result["parse_error"] = str(e)[:200]
            logger.error(f"PDF parse failed: {e}")
            return result

    def parse_local_file(self, file_path: str) -> dict:
        """Parse a local PDF file."""
        result = {
            "markdown": "",
            "sections": {},
            "parse_success": False,
            "parse_error": None,
        }

        if not HAS_DOCLING:
            result["parse_error"] = "Docling not installed"
            return result

        try:
            conversion = self.converter.convert(file_path)
            markdown = conversion.document.export_to_markdown()

            if not markdown or len(markdown.strip()) < 100:
                result["parse_error"] = "Docling returned minimal content"
                return result

            result["markdown"] = markdown
            result["parse_success"] = True

            for section_key in SECTION_KEYWORDS:
                section_text = self._extract_section(markdown, section_key)
                if section_text:
                    result["sections"][section_key] = section_text

            return result

        except Exception as e:
            result["parse_error"] = str(e)[:200]
            return result

    def find_pdf_link(self, page_url: str, max_hops: int = 2) -> Optional[str]:
        """
        Visit a page and look for PDF download links.
        Follows up to max_hops levels of promising intermediate links.
        Handles NSF, NIH, DOE, Grants.gov, and generic federal agency pages.
        """
        import requests as req
        visited = set()
        from urllib.parse import urljoin as _urljoin

        queue = [(page_url, 0)]

        while queue:
            current_url, depth = queue.pop(0)

            if current_url in visited or depth > max_hops:
                continue
            visited.add(current_url)

            try:
                resp = req.get(current_url, timeout=30, headers={
                    "User-Agent": "Mozilla/5.0 MindLight Grant Ingestor"
                })
                if resp.status_code != 200:
                    continue

                # If the URL itself is a PDF, return directly
                if _is_pdf_url(current_url, resp):
                    return current_url

                if not HAS_BS4:
                    # Crude regex fallback
                    pdf_links = re.findall(r'href=["\']([^"\']+\.pdf)', resp.text, re.I)
                    if pdf_links:
                        return _urljoin(current_url, pdf_links[0])
                    continue

                soup = BeautifulSoup(resp.text, "html.parser")

                nofo_keywords = [
                    "download", "nofo", "full announcement", "solicitation",
                    "funding opportunity", "program announcement", "view pdf",
                    "notice of funding", "rfp",
                ]

                # Strategy 1: Links where text OR href contains NOFO keyword + .pdf
                for a in soup.find_all("a", href=True):
                    link_text = (a.get_text() or "").lower()
                    href = a["href"].lower()
                    full_href = _urljoin(current_url, a["href"])
                    has_kw = any(kw in link_text or kw in href for kw in nofo_keywords)
                    is_pdf = href.endswith(".pdf") or ".pdf?" in href
                    if has_kw and is_pdf:
                        return full_href

                # Strategy 2: Any direct .pdf link
                for a in soup.find_all("a", href=True):
                    if a["href"].lower().endswith(".pdf"):
                        return _urljoin(current_url, a["href"])

                # Strategy 3: ZIP files (may contain NOFO PDF)
                for a in soup.find_all("a", href=True):
                    if a["href"].lower().endswith(".zip"):
                        return _urljoin(current_url, a["href"])

                # If no PDF found and we have hops remaining, follow promising links
                if depth < max_hops:
                    for a in soup.find_all("a", href=True):
                        link_text = (a.get_text() or "").lower()
                        href = a["href"].lower()
                        full_href = _urljoin(current_url, a["href"])

                        is_promising = any(
                            kw in link_text or kw in href
                            for kw in [
                                "nofo", "solicitation", "funding opportunity",
                                "full announcement", "rfp", "related document",
                                "application package", "view opportunity",
                            ]
                        ) and not href.endswith((".jpg", ".png", ".gif", ".zip"))

                        if is_promising and full_href not in visited:
                            queue.append((full_href, depth + 1))

            except Exception as e:
                logger.debug(f"Failed to find PDF link at {current_url[:60]}: {e}")
                continue

        return None

    def _extract_section(self, markdown: str, section_key: str) -> Optional[str]:
        """
        Extract a section from docling's structured Markdown.
        Finds the heading matching our keyword, grabs text until next same-level heading.
        """
        keywords = SECTION_KEYWORDS.get(section_key, [])
        lines = markdown.split("\n")

        for i, line in enumerate(lines):
            line_lower = line.lower().strip()
            # Check if this is a heading containing our keyword
            if line_lower.startswith("#"):
                heading_level = len(line_lower) - len(line_lower.lstrip("#"))
                heading_text = line_lower.lstrip("# ").strip()

                if any(kw in heading_text for kw in keywords):
                    # Found it — grab everything until next heading at same or higher level
                    content_lines = []
                    for j in range(i + 1, len(lines)):
                        next_line = lines[j].strip()
                        if next_line.startswith("#"):
                            next_level = len(next_line) - len(next_line.lstrip("#"))
                            if next_level <= heading_level:
                                break  # Reached next sibling or parent heading
                        content_lines.append(lines[j])

                    text = "\n".join(content_lines).strip()
                    return text if len(text) > 20 else None

        return None
