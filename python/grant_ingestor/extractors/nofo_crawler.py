"""
NOFOCrawler — deep-crawl chain to find NOFO PDFs for federal grants.

Simpler.Grants.gov was removed 2026-11-02. The chain is Grants.gov only:

  Layer 1: Grants.gov REST API  — fast, structured attachment folders
  Layer 2: Grants.gov Related Documents tab scrape — HTML scrape
  Layer 3: Grants.gov Package API — bundle download URL
  Layer 4: additional_info_url multi-hop scrape (up to 2 hops)

Usage:
    crawler = NOFOCrawler()
    pdf_url = crawler.find_nofo_pdf(
        source_id="361412",              # numeric Grants.gov ID
        opportunity_id="abc-123",        # Simpler API UUID (may be None)
        additional_info_url="https://…", # from grant record
    )
    if pdf_url:
        parsed = PDFParser().parse_pdf_url(pdf_url)
"""

import re
import time
import requests
from typing import Optional
from urllib.parse import urljoin, urlparse
from ..config import get_logger

logger = get_logger("extractor.nofo_crawler")

# --- Constants ---
GRANTS_GOV_OPP_DETAILS = "https://apply07.grants.gov/grantsws/rest/opportunity/details"
GRANTS_GOV_DETAIL_PAGE = "https://www.grants.gov/search-results-detail"

NOFO_KEYWORDS = [
    "nofo", "notice of funding", "notice of funding opportunity",
    "funding opportunity announcement", "solicitation", "full announcement",
    "program announcement", "rfp", "request for proposal", "foa",
    "funding opportunity", "guidance document",
]

COMMON_HEADERS = {
    "User-Agent": "Mozilla/5.0 MindLight/1.0 Grant Ingestor (contact@mindlightfilms.net)"
}


def _is_pdf_url(url: str, resp: Optional[requests.Response] = None) -> bool:
    """
    Determine if a URL points to a PDF.
    Checks URL extension first (fast), then Content-Type header if ambiguous.
    """
    parsed = urlparse(url)
    path = parsed.path.lower()

    # Direct extension check
    if path.endswith(".pdf"):
        return True

    # Some federal agencies use .aspx, no extension, or query params
    ambiguous = any(kw in path for kw in [".aspx", "/download", "/attachment", "/file"])
    if ambiguous and resp is not None:
        ct = resp.headers.get("Content-Type", "").lower()
        return "pdf" in ct

    return False


class NOFOCrawler:
    """
    Multi-layer NOFO PDF locator for federal grant opportunities.
    Call find_nofo_pdf() — it returns the first PDF URL found, or None.
    """

    def __init__(self, timeout: int = 25):
        self.timeout = timeout
        self.session = requests.Session()
        self.session.headers.update(COMMON_HEADERS)

    # ── Public API ────────────────────────────────────────────────────────

    def find_nofo_pdf(
        self,
        source_id: Optional[str] = None,
        opportunity_id: Optional[str] = None,
        additional_info_url: Optional[str] = None,
    ) -> Optional[str]:
        """
        Run all 5 layers in order, return first PDF URL found.

        Args:
            source_id: Numeric Grants.gov opportunity ID (e.g. "361412")
            opportunity_id: Simpler API UUID (may be None for gov-fallback grants)
            additional_info_url: URL from grant record (may be None or mailto:)
        """
        if source_id:
            # Layer 1: Grants.gov REST API — fastest
            url = self._layer1_grants_gov_rest(source_id)
            if url:
                logger.info(f"  ✅ [L1] Found NOFO via Grants.gov REST: {url[:60]}")
                return url

        if source_id:
            # Layer 3: Grants.gov detail page — scrape Related Documents section
            url = self._layer3_grants_gov_page(source_id)
            if url:
                logger.info(f"  ✅ [L3] Found NOFO via page scrape: {url[:60]}")
                return url

            # Layer 4: Grants.gov Package API
            url = self._layer4_package_api(source_id)
            if url:
                logger.info(f"  ✅ [L4] Found NOFO via Package API: {url[:60]}")
                return url

        # Layer 5: additional_info_url multi-hop
        if additional_info_url and not additional_info_url.startswith("mailto:"):
            url = self._layer5_multihop_scrape(additional_info_url)
            if url:
                logger.info(f"  ✅ [L5] Found NOFO via multi-hop scrape: {url[:60]}")
                return url

        logger.warning(f"  ⚠️ All 5 layers exhausted — no NOFO PDF found for source_id={source_id}")
        return None

    # ── Layer 1: Grants.gov REST API ─────────────────────────────────────

    def _layer1_grants_gov_rest(self, source_id: str) -> Optional[str]:
        """
        Hit the Grants.gov opportunity details REST endpoint.
        Returns attachment download URLs directly — no HTML scraping needed.
        """
        try:
            resp = self.session.get(
                GRANTS_GOV_OPP_DETAILS,
                params={"oppId": source_id},
                timeout=self.timeout,
            )
            if resp.status_code != 200:
                logger.debug(f"  [L1] Grants.gov REST returned {resp.status_code} for {source_id}")
                return None

            data = resp.json()

            # Path: synopsisAttachmentFolders[*].synopsisAttachments[*]
            folders = data.get("synopsisAttachmentFolders", []) or []
            all_attachments = []
            for folder in folders:
                all_attachments.extend(folder.get("synopsisAttachments", []) or [])

            # Also check top-level attachments
            all_attachments.extend(data.get("attachmentsList", []) or [])

            return self._pick_best_attachment(all_attachments, url_key="mimeType")

        except Exception as e:
            logger.debug(f"  [L1] REST layer failed: {e}")
            return None

    def _pick_best_attachment(self, attachments: list, url_key: str = "mimeType") -> Optional[str]:
        """Score attachments and return the best NOFO PDF URL based on keywords and file size."""
        candidates = []

        for att in attachments:
            # Normalize field names across Grants.gov and Simpler API formats
            name = (
                att.get("fileName") or att.get("file_name") or
                att.get("name") or ""
            ).lower()
            desc = (
                att.get("description") or att.get("file_description") or ""
            ).lower()
            mime = (
                att.get("mimeType") or att.get("mime_type") or ""
            ).lower()
            download = (
                att.get("downloadURL") or att.get("download_path") or
                att.get("url") or ""
            )

            # Extract size for tie-breaking
            size = att.get("fileSize") or att.get("file_size_bytes") or att.get("size") or 0
            if isinstance(size, str) and size.isdigit():
                size = int(size)
            elif not isinstance(size, (int, float)):
                size = 0

            if not download:
                continue

            is_pdf = "pdf" in mime or name.endswith(".pdf")
            has_nofo_kw = any(kw in name or kw in desc for kw in NOFO_KEYWORDS)

            # Score: NOFO keyword + PDF = best; just PDF = ok
            score = (2 if has_nofo_kw else 0) + (1 if is_pdf else 0)
            if score > 0:
                candidates.append((score, size, download))

        if not candidates:
            return None

        # Sort by score (desc), then by size (desc).
        # The largest file is usually the full NOFO, not a 1-page summary.
        candidates.sort(key=lambda x: (x[0], x[1]), reverse=True)
        return candidates[0][2]

    # ── Layer 2: Grants.gov Detail Page Scrape ────────────────────────────

    def _layer3_grants_gov_page(self, source_id: str) -> Optional[str]:
        """
        Scrape the grants.gov/search-results-detail/{id} page.
        Specifically targets the Related Documents section and Package links.
        Falls back to any anchor with NOFO keywords.
        """
        try:
            from bs4 import BeautifulSoup
        except ImportError:
            logger.debug("  [L3] BeautifulSoup not available, skipping page scrape")
            return None

        page_url = f"{GRANTS_GOV_DETAIL_PAGE}/{source_id}"
        try:
            resp = self.session.get(page_url, timeout=self.timeout)
            if resp.status_code != 200:
                return None

            soup = BeautifulSoup(resp.text, "html.parser")

            # Strategy A: Look in Related Documents / Package tab sections
            related_sections = soup.find_all(
                ["div", "section", "table"],
                id=re.compile(r"related|document|package|attachment", re.I),
            )
            related_sections += soup.find_all(
                ["div", "section"],
                class_=re.compile(r"related|document|package|attachment", re.I),
            )

            for section in related_sections:
                url = self._find_nofo_link_in_element(section, page_url)
                if url:
                    return url

            # Strategy B: Any anchor on the page with NOFO keyword in text or href
            return self._find_nofo_link_in_element(soup, page_url)

        except Exception as e:
            logger.debug(f"  [L3] Page scrape failed: {e}")
            return None

    def _find_nofo_link_in_element(self, element, base_url: str) -> Optional[str]:
        """
        Within a BeautifulSoup element, find the best NOFO PDF link.
        Priority: NOFO keyword + .pdf > NOFO keyword > .pdf
        """
        candidates = []

        for a in element.find_all("a", href=True):
            href = a["href"]
            text = (a.get_text() or "").lower()
            href_lower = href.lower()

            has_nofo_kw = any(kw in text or kw in href_lower for kw in NOFO_KEYWORDS)
            is_pdf_ext  = href_lower.endswith(".pdf") or ".pdf?" in href_lower
            is_ambiguous_dl = any(
                kw in href_lower for kw in ["/download", "/attachment", "/file", ".aspx"]
            )

            if is_pdf_ext or (has_nofo_kw and is_ambiguous_dl) or has_nofo_kw:
                score = (2 if has_nofo_kw else 0) + (1 if is_pdf_ext else 0)
                full_url = urljoin(base_url, href)
                candidates.append((score, full_url))

        if not candidates:
            return None

        candidates.sort(key=lambda x: x[0], reverse=True)
        best_url = candidates[0][1]

        # Verify the link actually points to a PDF (HEAD request)
        try:
            head = self.session.head(best_url, allow_redirects=True, timeout=10)
            ct = head.headers.get("Content-Type", "")
            if "pdf" in ct:
                return best_url
            elif head.status_code == 200:
                # Might still be a PDF with wrong Content-Type (some federal sites)
                # Accept if it has .pdf extension or NOFO keyword in the URL
                if ".pdf" in best_url.lower() or any(kw in best_url.lower() for kw in NOFO_KEYWORDS):
                    return best_url
        except Exception:
            # Network error on HEAD — return the URL anyway, let the parser handle it
            return best_url

        return None

    # ── Layer 4: Grants.gov Package API ──────────────────────────────────

    def _layer4_package_api(self, source_id: str) -> Optional[str]:
        """
        Try the Grants.gov application package endpoint to find package PDF URLs.
        The package contains the full application kit including NOFO.
        """
        try:
            # Get package list for this opportunity
            resp = self.session.get(
                "https://apply07.grants.gov/grantsws/rest/opportunity/oppPackages",
                params={"oppId": source_id},
                timeout=self.timeout,
            )
            if resp.status_code != 200:
                return None

            data = resp.json()
            packages = data.get("packagesVO", []) or []

            for pkg in packages:
                pkg_id = pkg.get("packageId") or pkg.get("id")
                if not pkg_id:
                    continue

                # Get package details
                pkg_resp = self.session.get(
                    "https://apply07.grants.gov/grantsws/rest/opportunity/checkPackage",
                    params={"packageId": pkg_id},
                    timeout=self.timeout,
                )
                if pkg_resp.status_code != 200:
                    continue

                pkg_data = pkg_resp.json()
                forms = pkg_data.get("forms", []) or []

                # Look for NOFO-like forms
                for form in forms:
                    name = (form.get("formName") or "").lower()
                    if any(kw in name for kw in NOFO_KEYWORDS):
                        form_url = form.get("formUrl") or form.get("url")
                        if form_url:
                            return urljoin("https://apply07.grants.gov", form_url)

        except Exception as e:
            logger.debug(f"  [L4] Package API layer failed: {e}")

        return None

    # ── Layer 5: Multi-hop additional_info_url scrape ─────────────────────

    def _layer5_multihop_scrape(self, start_url: str, max_hops: int = 2) -> Optional[str]:
        """
        Visit a URL and search for NOFO PDF links.
        If no PDF found but there are promising intermediate links,
        follow them one level deeper (up to max_hops).
        """
        try:
            from bs4 import BeautifulSoup
        except ImportError:
            return None

        visited = set()
        queue = [(start_url, 0)]

        while queue:
            current_url, depth = queue.pop(0)

            if current_url in visited or depth > max_hops:
                continue
            visited.add(current_url)

            try:
                resp = self.session.get(current_url, timeout=self.timeout)
                if resp.status_code != 200:
                    continue

                # If the URL itself is a PDF, return it directly
                if _is_pdf_url(current_url, resp):
                    return current_url

                # Check Content-Type — if PDF, return directly
                if "pdf" in resp.headers.get("Content-Type", "").lower():
                    return current_url

                soup = BeautifulSoup(resp.text, "html.parser")

                # Look for direct PDF links first
                pdf_url = self._find_nofo_link_in_element(soup, current_url)
                if pdf_url:
                    return pdf_url

                # If no PDF found and we have hops left, follow promising links
                if depth < max_hops:
                    for a in soup.find_all("a", href=True):
                        href = a["href"].lower()
                        text = (a.get_text() or "").lower()

                        # Only follow links that look like they lead to grant docs
                        is_promising = any(
                            kw in text or kw in href
                            for kw in ["nofo", "solicitation", "funding opportunity",
                                       "full announcement", "rfp", "related document",
                                       "application package", "view opportunity"]
                        )
                        # Don't follow external non-grants.gov domains
                        full_href = urljoin(current_url, a["href"])
                        if is_promising and full_href not in visited:
                            queue.append((full_href, depth + 1))

                time.sleep(0.3)  # Be polite

            except Exception as e:
                logger.debug(f"  [L5] Failed at {current_url[:50]}: {e}")
                continue

        return None
