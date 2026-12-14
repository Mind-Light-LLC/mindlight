"""
MIND LIGHT — SOLICITATION PDF PARSER (Docling-Powered)
======================================================
Downloads and parses grant solicitation/NOFO PDFs using IBM's Docling
for document understanding. Docling converts PDFs into structured Markdown
with proper headings, tables, and lists — so we don't need deep regex
section-matching. We just slice the Markdown by headings.

Workflow:
  1. Receive "Link to Additional Information" URL from Grants.gov
  2. Visit that page → find the solicitation PDF download link
  3. Download the PDF
  4. Docling converts PDF → structured Markdown
  5. Extract sections by heading: required docs, eligibility, etc.

Supports PDFs from NSF, NIH, DOE, and all federal agencies.

Usage:
    from solicitation_parser import SolicitationParser
    parser = SolicitationParser()
    result = parser.parse_from_url("https://www.nsf.gov/publications/pub_summ.jsp?ods_key=nsf24563")
"""

import os
import re
import sys
import logging
import tempfile
import hashlib
import requests
from urllib.parse import urljoin, urlparse
from typing import Optional, Dict, List, Any

# Docling — the primary document engine
try:
    from docling.document_converter import DocumentConverter
    HAS_DOCLING = True
except ImportError:
    HAS_DOCLING = False

try:
    from bs4 import BeautifulSoup
    HAS_BS4 = True
except ImportError:
    HAS_BS4 = False

logging.basicConfig(level=logging.INFO, format='%(asctime)s | %(levelname)s | %(message)s')
logger = logging.getLogger(__name__)

# ── Constants ────────────────────────────────────────────────────────────────

# Known federal agency publication page patterns for PDF discovery
AGENCY_PDF_PATTERNS = {
    'nsf': ['download the solicitation', 'download the publication', 'download pdf'],
    'nih': ['full announcement', 'download', 'pdf version'],
    'doe': ['funding opportunity announcement', 'download foa', 'download pdf'],
}

# Section heading keywords — docling gives us proper markdown headings,
# so we just match these against the heading text to slice sections.
SECTION_KEYWORDS = {
    'required_documents': [
        'required documents', 'application contents', 'submission requirements',
        'application components', 'what to submit', 'application package',
        'proposal contents', 'proposal preparation', 'content and form',
        'required application', 'forms and documents',
    ],
    'eligibility': [
        'eligibility', 'who may submit', 'who can apply', 'eligible applicants',
        'eligible organizations', 'applicant eligibility', 'who is eligible',
    ],
    'evaluation_criteria': [
        'evaluation criteria', 'review criteria', 'selection criteria',
        'merit review', 'scoring criteria', 'review process', 'assessment criteria',
    ],
    'budget_info': [
        'budget', 'funding amount', 'funding information', 'award information',
        'award amount', 'cost sharing', 'matching funds', 'award size',
    ],
    'key_dates': [
        'key dates', 'important dates', 'deadline', 'due date',
        'submission date', 'timeline', 'submission deadline',
    ],
    'program_description': [
        'program description', 'program overview', 'program summary',
        'program objectives', 'purpose of this program', 'purpose of the program',
        'funding opportunity description', 'summary of funding',
    ],
}

# Known document name patterns for augmenting what we find
KNOWN_DOCUMENT_PATTERNS = [
    (r'SF[\s-]?424[A-Z]?', 'SF-424 Application for Federal Assistance'),
    (r'SF[\s-]?424A', 'SF-424A Budget Information'),
    (r'SF[\s-]?424B', 'SF-424B Assurances'),
    (r'SF[\s-]?LLL', 'SF-LLL Disclosure of Lobbying Activities'),
    (r'project\s+narrative', 'Project Narrative'),
    (r'budget\s+(?:narrative|justification)', 'Budget Narrative/Justification'),
    (r'biographical\s+sketch', 'Biographical Sketch(es) of Key Personnel'),
    (r'current\s+and\s+pending', 'Current and Pending Support'),
    (r'facilities.*equipment', 'Facilities, Equipment and Other Resources'),
    (r'data\s+management\s+plan', 'Data Management Plan'),
    (r'letters?\s+of\s+(?:support|commitment)', 'Letters of Support/Commitment'),
    (r'logic\s+model', 'Logic Model'),
    (r'indirect\s+cost', 'Indirect Cost Rate Agreement'),
    (r'501\s*\(\s*c\s*\)\s*\(\s*3\s*\)', '501(c)(3) IRS Determination Letter'),
    (r'irs\s+determination', 'IRS Determination Letter'),
    (r'audit(?:ed)?\s+financial', 'Audited Financial Statements'),
    (r'irb\s+approval', 'IRB Approval (if applicable)'),
    (r'community\s+needs\s+assessment', 'Community Needs Assessment'),
    (r'sustainability\s+plan', 'Sustainability Plan'),
    (r'evaluation\s+plan', 'Evaluation Plan'),
    (r'management\s+plan', 'Management Plan'),
]


class SolicitationParser:
    """Downloads and parses federal grant solicitation PDFs using Docling."""

    def __init__(self, cache_dir: Optional[str] = None):
        self.cache_dir = cache_dir or os.path.join(tempfile.gettempdir(), 'mindlight_solicitations')
        os.makedirs(self.cache_dir, exist_ok=True)
        self.session = requests.Session()
        self.session.headers.update({
            'User-Agent': 'MindLight-GrantHarvester/2.0 (nonprofit-platform; research)',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        })
        # Lazy-init docling converter (heavy on first load)
        self._converter = None

    @property
    def converter(self):
        """Lazy-load the Docling DocumentConverter."""
        if self._converter is None:
            if not HAS_DOCLING:
                raise ImportError("docling is required. Install: pip install docling")
            self._converter = DocumentConverter()
        return self._converter

    # ── Public API ───────────────────────────────────────────────────────

    def parse_from_url(self, additional_info_url: str) -> Dict[str, Any]:
        """
        Full pipeline: follow the additional info URL → find PDF → 
        use Docling to convert → slice structured Markdown by sections.
        
        Args:
            additional_info_url: The "Link to Additional Information" from Grants.gov
            
        Returns:
            Dict with: pdf_url, required_documents, eligibility, 
            evaluation_criteria, budget_info, key_dates, program_description,
            markdown_preview, parse_success, parse_error
        """
        result = {
            'pdf_url': None,
            'required_documents': [],
            'eligibility': None,
            'evaluation_criteria': None,
            'budget_info': None,
            'key_dates': None,
            'program_description': None,
            'full_markdown': None,
            'markdown_preview': None,
            'parse_success': False,
            'parse_error': None,
        }

        try:
            # Step 1: Determine the source — direct PDF or a publication page
            source_url = additional_info_url
            if not additional_info_url.lower().endswith('.pdf'):
                # Visit the page and find the PDF link
                pdf_url = self._find_pdf_link(additional_info_url)
                if pdf_url:
                    source_url = pdf_url
                    result['pdf_url'] = pdf_url
                else:
                    # No PDF found — try converting the HTML page directly via Docling
                    logger.info(f"  No PDF found, Docling will try the HTML page directly")
                    result['pdf_url'] = None
            else:
                result['pdf_url'] = additional_info_url

            # Step 2: Download if needed, then let Docling convert
            markdown = self._convert_with_docling(source_url)

            if not markdown:
                result['parse_error'] = 'Docling could not extract content from source'
                return result

            logger.info(f"  ✅ Docling produced {len(markdown)} chars of structured Markdown")
            result['full_markdown'] = markdown
            result['markdown_preview'] = markdown[:2000]

            # Step 3: Extract sections from the structured Markdown
            result['required_documents'] = self._extract_required_documents(markdown)
            result['eligibility'] = self._extract_section(markdown, 'eligibility')
            result['evaluation_criteria'] = self._extract_section(markdown, 'evaluation_criteria')
            result['budget_info'] = self._extract_section(markdown, 'budget_info')
            result['key_dates'] = self._extract_section(markdown, 'key_dates')
            result['program_description'] = self._extract_section(markdown, 'program_description')
            result['parse_success'] = True

        except Exception as e:
            result['parse_error'] = str(e)[:500]
            logger.error(f"  ❌ Solicitation parse failed: {e}")

        return result

    def find_solicitation_pdf_url(self, additional_info_url: str) -> Optional[str]:
        """
        Just find the PDF URL without downloading/parsing.
        Useful for a quick enrichment pass.
        """
        if additional_info_url.lower().endswith('.pdf'):
            return additional_info_url
        return self._find_pdf_link(additional_info_url)

    # ── Docling Conversion ───────────────────────────────────────────────

    def _convert_with_docling(self, source_url: str) -> Optional[str]:
        """
        Use Docling's DocumentConverter to convert a PDF (or HTML) to Markdown.
        Docling handles the fetch internally — it accepts both URLs and file paths.
        """
        try:
            logger.info(f"  📥 Docling converting: {source_url[:80]}...")

            # If it's a remote PDF, download first to cache (Docling can also
            # handle URLs directly, but caching helps avoid re-downloads)
            local_path = None
            if source_url.lower().endswith('.pdf') and source_url.startswith('http'):
                local_path = self._download_to_cache(source_url)
                if local_path:
                    source = local_path
                else:
                    source = source_url  # fallback to letting Docling fetch
            else:
                source = source_url

            # Docling conversion — this is where the magic happens
            conversion_result = self.converter.convert(source)
            doc = conversion_result.document

            # Export to Markdown (Docling preserves headings, tables, lists)
            markdown = doc.export_to_markdown()

            if markdown and len(markdown.strip()) > 100:
                return markdown
            else:
                logger.debug(f"  Docling produced empty/minimal output")
                return None

        except Exception as e:
            logger.error(f"  Docling conversion failed: {e}")
            return None

    def _download_to_cache(self, pdf_url: str) -> Optional[str]:
        """Download a PDF to the cache directory. Returns local path or None."""
        try:
            response = self.session.get(pdf_url, timeout=60)
            if response.status_code != 200:
                return None

            content = response.content
            if len(content) > 50_000_000:  # 50MB limit
                logger.warning(f"  ⚠️ PDF too large ({len(content)/1_000_000:.1f}MB), skipping cache")
                return None

            url_hash = hashlib.md5(pdf_url.encode()).hexdigest()[:12]
            cache_path = os.path.join(self.cache_dir, f"solicitation_{url_hash}.pdf")
            with open(cache_path, 'wb') as f:
                f.write(content)

            return cache_path
        except Exception as e:
            logger.debug(f"  Cache download failed: {e}")
            return None

    # ── PDF Discovery (find the download link on publication pages) ───────

    def _find_pdf_link(self, page_url: str) -> Optional[str]:
        """
        Visit a publication page and find the solicitation PDF download link.
        Handles NSF, NIH, DOE, and generic federal agency pages.
        """
        if not HAS_BS4:
            logger.warning("  ⚠️ beautifulsoup4 not installed, cannot scrape for PDF link")
            return None

        try:
            response = self.session.get(page_url, timeout=30, allow_redirects=True)
            if response.status_code != 200:
                logger.debug(f"  Page returned {response.status_code}: {page_url}")
                return None

            soup = BeautifulSoup(response.text, 'html.parser')
            domain = urlparse(page_url).netloc.lower()

            # Strategy 1: Match known button/link text patterns
            pdf_url = self._find_pdf_by_text(soup, page_url, domain)
            if pdf_url:
                return pdf_url

            # Strategy 2: Find .pdf links, prioritize solicitation-related ones
            pdf_url = self._find_pdf_by_extension(soup, page_url)
            if pdf_url:
                return pdf_url

            # Strategy 3: Keyword matching in href
            pdf_url = self._find_pdf_by_keywords(soup, page_url)
            if pdf_url:
                return pdf_url

            logger.debug(f"  No PDF link found on {page_url}")
            return None

        except Exception as e:
            logger.debug(f"  Error finding PDF link: {e}")
            return None

    def _find_pdf_by_text(self, soup, page_url: str, domain: str) -> Optional[str]:
        """Find PDF links by matching button/link text patterns."""
        # Build text patterns (agency-specific first, then generic)
        patterns = [
            'download the solicitation', 'download the publication',
            'download pdf', 'full announcement', 'funding opportunity announcement',
            'download nofo', 'view full text', 'solicitation pdf',
        ]
        for agency_key, agency_patterns in AGENCY_PDF_PATTERNS.items():
            if agency_key in domain:
                patterns = agency_patterns + patterns
                break

        for link in soup.find_all('a', href=True):
            link_text = link.get_text(strip=True).lower()
            for pattern in patterns:
                if pattern in link_text:
                    return self._resolve_url(link['href'], page_url)

        # Check onclick attributes
        for btn in soup.find_all(['button', 'a'], onclick=True):
            onclick = btn.get('onclick', '').lower()
            if '.pdf' in onclick:
                match = re.search(r"['\"]([^'\"]*\.pdf[^'\"]*)['\"]", onclick)
                if match:
                    return self._resolve_url(match.group(1), page_url)

        return None

    def _find_pdf_by_extension(self, soup, page_url: str) -> Optional[str]:
        """Find .pdf links, scored by relevance."""
        pdf_links = []
        for link in soup.find_all('a', href=True):
            href = link['href']
            if href.lower().endswith('.pdf') and 'accessibility' not in href.lower():
                text = link.get_text(strip=True).lower()
                score = 1
                if any(kw in text for kw in ['solicitation', 'nofo', 'announcement', 'foa', 'guidelines']):
                    score = 10
                elif any(kw in href.lower() for kw in ['solicitation', 'nofo', 'announcement', 'foa', 'guidelines']):
                    score = 8
                elif any(kw in text for kw in ['full', 'complete', 'publication']):
                    score = 5
                pdf_links.append((score, href))

        if pdf_links:
            pdf_links.sort(key=lambda x: x[0], reverse=True)
            return self._resolve_url(pdf_links[0][1], page_url)
        return None

    def _find_pdf_by_keywords(self, soup, page_url: str) -> Optional[str]:
        """Find links with solicitation-related keywords in href."""
        keywords = ['solicitation', 'nofo', 'announcement', 'funding-opportunity', 'publication']
        for link in soup.find_all('a', href=True):
            href = link['href'].lower()
            if any(kw in href for kw in keywords):
                if '.pdf' in href or 'download' in href or 'document' in href:
                    return self._resolve_url(link['href'], page_url)
        return None

    def _resolve_url(self, href: str, base_url: str) -> str:
        """Resolve relative URLs."""
        if href.startswith(('http://', 'https://')):
            return href
        return urljoin(base_url, href)

    # ── Section Extraction from Markdown ─────────────────────────────────

    def _extract_section(self, markdown: str, section_key: str) -> Optional[str]:
        """
        Extract a section from docling's structured Markdown output.
        
        Docling preserves heading hierarchy (# ## ### etc), so we find the 
        heading that matches our keyword, then grab everything until the 
        next heading at the same or higher level.
        """
        if section_key not in SECTION_KEYWORDS:
            return None

        keywords = SECTION_KEYWORDS[section_key]
        lines = markdown.split('\n')

        for i, line in enumerate(lines):
            # Check if this line is a markdown heading
            heading_match = re.match(r'^(#{1,4})\s+(.+)', line)
            if not heading_match:
                continue

            heading_level = len(heading_match.group(1))
            heading_text = heading_match.group(2).strip().lower()

            # Does this heading match our section keywords?
            if not any(kw in heading_text for kw in keywords):
                continue

            # Found it! Collect content until next heading at same or higher level
            content_lines = []
            for j in range(i + 1, len(lines)):
                next_heading = re.match(r'^(#{1,4})\s+', lines[j])
                if next_heading and len(next_heading.group(1)) <= heading_level:
                    break
                content_lines.append(lines[j])

            section_text = '\n'.join(content_lines).strip()
            if section_text and len(section_text) > 10:
                # Cap at 3000 chars
                return section_text[:3000] + ('...' if len(section_text) > 3000 else '')

        return None

    def _extract_required_documents(self, markdown: str) -> List[str]:
        """
        Extract required documents from the Markdown.
        
        Two-pass approach:
        1. Find the "required documents" section and pull list items
        2. Pattern-match known federal form names across the full text
        """
        documents = set()

        # Pass 1: Section-based extraction
        section = self._extract_section(markdown, 'required_documents')
        if section:
            # Markdown list items: "- item" or "* item" or "1. item"
            list_items = re.findall(r'(?:^|\n)\s*(?:[-*•]|\d+\.)\s+(.+)', section)
            for item in list_items:
                item = item.strip()
                if 5 < len(item) < 200:
                    documents.add(item)

        # Pass 2: Pattern-match known document names across the full Markdown
        for pattern, doc_name in KNOWN_DOCUMENT_PATTERNS:
            if re.search(pattern, markdown, re.IGNORECASE):
                documents.add(doc_name)

        return sorted(list(documents))


# ── Standalone Entry Point ───────────────────────────────────────────────────

if __name__ == '__main__':
    import argparse

    parser_cli = argparse.ArgumentParser(description='Solicitation PDF Parser (Docling-powered)')
    parser_cli.add_argument('url', help='URL to parse (additional info URL or direct PDF URL)')
    parser_cli.add_argument('--verbose', '-v', action='store_true', help='Verbose output')
    args = parser_cli.parse_args()

    if args.verbose:
        logging.getLogger().setLevel(logging.DEBUG)

    if not HAS_DOCLING:
        print("❌ Docling not installed. Install it:")
        print("   pip install docling")
        sys.exit(1)

    parser = SolicitationParser()
    result = parser.parse_from_url(args.url)

    print("\n" + "=" * 70)
    print("  📄 SOLICITATION PARSE RESULTS (Docling)")
    print("=" * 70)
    print(f"\n  PDF URL: {result.get('pdf_url', 'Not found')}")
    print(f"  Parse Success: {result.get('parse_success', False)}")

    if result.get('parse_error'):
        print(f"  Error: {result['parse_error']}")

    if result.get('required_documents'):
        print(f"\n  📋 Required Documents ({len(result['required_documents'])}):")
        for doc in result['required_documents']:
            print(f"     • {doc}")

    if result.get('eligibility'):
        print(f"\n  ✅ Eligibility:\n     {result['eligibility'][:500]}")

    if result.get('evaluation_criteria'):
        print(f"\n  ⭐ Evaluation Criteria:\n     {result['evaluation_criteria'][:500]}")

    if result.get('budget_info'):
        print(f"\n  💰 Budget Info:\n     {result['budget_info'][:500]}")

    if result.get('key_dates'):
        print(f"\n  📅 Key Dates:\n     {result['key_dates'][:500]}")

    if result.get('program_description'):
        print(f"\n  📖 Program Description:\n     {result['program_description'][:500]}")

    print("\n" + "=" * 70)
