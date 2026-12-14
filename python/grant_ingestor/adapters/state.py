"""
Registry-driven state grant adapter.
"""

import math
from datetime import datetime
from typing import Any, Optional

from .base import BaseAdapter, RawGrant
from .state_portal_discovery import collect_listing_url_candidates
from ..config import get_logger, get_gemini, GEMINI_MODEL, STATE_PORTALS
from ..upstream_access import classify_upstream_access, summarize_upstream_access_signals

logger = get_logger("adapter.state")

# Try importing Playwright
try:
    from playwright.sync_api import sync_playwright
    HAS_PLAYWRIGHT = True
except ImportError:
    HAS_PLAYWRIGHT = False

# Try importing BeautifulSoup
try:
    from bs4 import BeautifulSoup
    HAS_BS4 = True
except ImportError:
    HAS_BS4 = False


class StateAdapter(BaseAdapter):
    """
    Scrapes state grant portals using Playwright + Gemini LLM analysis.

    The G.R.A.N.T. (Grant Research Assisting Nonprofits Today) pipeline:
    1. SCOUT: Render portal page, use Gemini to find active grant URLs
    2. DEEP DIVE: Visit each grant page, extract structured data
    3. DOCUMENT: Find and parse NOFO PDFs if available
    """

    source_name = "state_portal"
    source_type = "state"

    def __init__(self, state_code: str = "ca"):
        self.state_code = state_code.lower()
        portal = STATE_PORTALS.get(self.state_code)
        if not portal:
            raise ValueError(f"No portal configured for state: {state_code}")
        self.portal_url = portal["url"]
        self.state_name = portal["name"]
        self.source_key = portal["key"]
        self.source_name = self.source_key
        self.portal_mode = portal.get("mode", "html_index")
        self.seed_urls = portal.get("seed_urls", []) or [self.portal_url]
        self.allowed_domains = portal.get("allowed_domains", [])

    def fetch_listings(self, limit: int = 50, since: Optional[datetime] = None) -> list[RawGrant]:
        """Scout the state portal for grant listing URLs, then deep-dive each one."""
        if not HAS_PLAYWRIGHT:
            logger.error("Playwright required for state portal scraping. Install with: pip install playwright && playwright install chromium")
            return []

        logger.info(f"🔍 Scouting {self.state_name} grants portal ({self.portal_mode}): {self.portal_url}")

        # Phase 1: Scout — find grant URLs on the portal
        grant_urls, _access_signals = self._scout_portal()
        if not grant_urls:
            logger.warning(f"No grant URLs found on {self.state_name} portal")
            return []

        logger.info(f"📋 Found {len(grant_urls)} grant URLs, processing up to {limit}")

        # Phase 2: Deep dive each URL
        grants = []
        for url in grant_urls[:limit]:
            try:
                raw = self._deep_dive_grant(url)
                if raw:
                    grants.append(raw)
                    logger.info(f"  ✅ {raw.title[:60]}")
            except Exception as e:
                logger.warning(f"  ❌ Failed to process {url[:80]}: {e}")

        return grants

    def fetch_detail(self, raw_grant: RawGrant) -> RawGrant:
        """For state grants, detail is already fetched during deep dive."""
        return raw_grant

    # ── Phase 1: Scout ──────────────────────────────────────────────────────

    def _scout_portal(self) -> tuple[list[str], list[dict[str, Any]]]:
        """Render portal seed pages and combine deterministic link harvest + Gemini."""
        seeds = self.seed_urls or [self.portal_url]
        first_html: str | None = None
        deterministic_urls: list[str] = []
        access_signals: list[dict[str, Any]] = []

        for seed in seeds:
            html, meta = self._render_page_with_access(seed)
            ua = meta.get("upstream_access") if isinstance(meta, dict) else None
            if isinstance(ua, dict):
                access_signals.append(ua)
            if not html:
                continue
            if first_html is None:
                first_html = html
            found = collect_listing_url_candidates(
                html,
                portal_url=self.portal_url,
                allowed_domains=self.allowed_domains,
                mode=self.portal_mode,
            )
            deterministic_urls.extend(found)

        deterministic_urls = list(dict.fromkeys(deterministic_urls))
        if deterministic_urls:
            logger.info(
                f"  📎 Deterministic crawler found {len(deterministic_urls)} grant URL candidates"
            )

        html = first_html
        if not html:
            return [], access_signals

        regex_urls = deterministic_urls

        cleaned = self._clean_html_keep_links(html, self.portal_url)

        # Strategy 2: Gemini analysis of the rendered page
        prompt = f"""You are looking at a state government grants portal for {self.state_name}.

The page HTML contains links to individual grant opportunity pages. Your job is to find ALL of them.

Look for <a href="..."> links that point to grant detail pages or program detail pages.
Only keep URLs that belong to approved domains for this source.

Allowed domains: {", ".join(self.allowed_domains) if self.allowed_domains else "same site only"}

Return ONLY a JSON array of full URLs (no explanation). If no grant URLs found, return [].

HTML (with links preserved, truncated to 20000 chars):
{cleaned[:20000]}"""

        gemini_urls = []
        try:
            response = self._call_gemini(prompt)
            import json
            text = response.strip()
            if text.startswith("```"):
                text = text.split("\n", 1)[1].rsplit("```", 1)[0].strip()
            urls = json.loads(text)
            if isinstance(urls, list):
                gemini_urls = [u for u in urls if isinstance(u, str) and u.startswith("http")]
                logger.info(f"  🤖 Gemini found {len(gemini_urls)} grant URLs")
        except Exception as e:
            logger.warning(f"Gemini scout failed: {e}")

        # Combine and deduplicate
        all_urls = list(dict.fromkeys(gemini_urls + regex_urls))
        return all_urls, access_signals

    def probe(self, sample_size: int = 10) -> dict:
        """Basic health probe for a state source before activation."""
        listing_urls, access_signals = self._scout_portal()
        summary = summarize_upstream_access_signals(access_signals)
        if not listing_urls:
            return {
                "passed": False,
                "probe_status": "failed",
                "listing_count": 0,
                "normalized_count": 0,
                "error_summary": "No grant detail URLs were discovered during source probe.",
                "upstream_access_signals": access_signals,
                "upstream_access_summary": summary,
            }

        normalized = []
        failures = []
        threshold = max(2, math.ceil(sample_size * 0.45))
        for url in listing_urls[:sample_size]:
            try:
                raw = self._deep_dive_grant(url)
                if raw and raw.title and raw.funder_name:
                    normalized.append(raw)
                else:
                    failures.append(url)
            except Exception as exc:
                failures.append(f"{url}: {exc}")

        passes = len(normalized) >= min(threshold, sample_size)

        return {
            "passed": passes,
            "probe_status": "passed" if passes else "failed",
            "listing_count": len(listing_urls),
            "normalized_count": len(normalized),
            "sample_titles": [grant.title for grant in normalized[:3]],
            "error_summary": failures[0] if failures else None,
            "upstream_access_signals": access_signals,
            "upstream_access_summary": summary,
        }

    # ── Phase 2: Deep Dive ──────────────────────────────────────────────────

    def _deep_dive_grant(self, grant_url: str) -> Optional[RawGrant]:
        """Visit an individual grant page and extract structured data."""
        html, access_meta = self._render_page_with_access(grant_url)
        if not html:
            return None

        cleaned = self._clean_html(html, grant_url)

        prompt = f"""Analyze this state grant page and extract structured information.

Return a JSON object with these fields (use null for unavailable):
{{
  "title": "Grant title",
  "funder_name": "Funding agency/department",
  "description": "Full description (up to 2000 chars)",
  "amount_min": null or number,
  "amount_max": null or number,
  "deadline": "ISO date string or null",
  "eligibility_criteria": "Who can apply",
  "focus_areas": ["area1", "area2"],
  "application_url": "URL to apply or learn more",
  "nofo_url": "URL to NOFO/RFP PDF if found, else null"
}}

State: {self.state_name}
Page URL: {grant_url}

HTML (truncated to 15000 chars):
{cleaned[:15000]}"""

        try:
            response = self._call_gemini(prompt)
            import json
            text = response.strip()
            if text.startswith("```"):
                text = text.split("\n", 1)[1].rsplit("```", 1)[0].strip()
            data = json.loads(text)

            if not data.get("title"):
                return None

            import hashlib
            source_id = f"{self.state_code}-{hashlib.md5(grant_url.encode()).hexdigest()[:12]}"

            portal_metadata: dict[str, Any] = {
                "portal_detail_url": grant_url,
                "portal_mode": self.portal_mode,
            }
            if isinstance(access_meta, dict):
                ua = access_meta.get("upstream_access")
                if isinstance(ua, dict):
                    portal_metadata["upstream_access"] = ua

            return RawGrant(
                title=data["title"],
                funder_name=data.get("funder_name", f"{self.state_name} State Agency"),
                source=self.source_name,
                source_id=source_id,
                description=(data.get("description") or "")[:5000],
                amount_min=data.get("amount_min"),
                amount_max=data.get("amount_max"),
                deadline=data.get("deadline"),
                focus_areas=data.get("focus_areas", ["General"]),
                geographic_focus=[self.state_code.upper(), "United States"],
                application_url=data.get("application_url", grant_url),
                eligibility_criteria=data.get("eligibility_criteria"),
                startup_friendly=False,
                grant_type="state",
                state=self.state_code.upper(),
                nofo_url=data.get("nofo_url"),
                raw_data=portal_metadata,
            )

        except Exception as e:
            logger.warning(f"Gemini deep dive failed for {grant_url[:60]}: {e}")
            return None

    # ── Helpers ──────────────────────────────────────────────────────────────

    def _render_page_with_access(self, url: str, timeout: int = 30000) -> tuple[Optional[str], dict[str, Any]]:
        """Render with Playwright; attach upstream_access signal for ingestion / probes."""
        if not HAS_PLAYWRIGHT:
            return None, {}

        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(headless=True)
                context = browser.new_context(
                    user_agent="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36"
                )
                page = context.new_page()
                resp = page.goto(url, wait_until="domcontentloaded", timeout=max(timeout, 45000))
                import time

                time.sleep(3)
                html = page.content()
                final_url = page.url
                browser.close()

                signal = classify_upstream_access(
                    response_status=resp.status if resp else None,
                    initial_url=url,
                    final_url=final_url,
                    html=html,
                )
                meta: dict[str, Any] = {"upstream_access": signal}
                if signal.get("kind"):
                    logger.info(
                        "upstream_access "
                        f"source_key={self.source_key} url={url[:96]} "
                        f"kind={signal.get('kind')} status={signal.get('http_status')}"
                    )
                return html, meta
        except Exception as e:
            logger.error(f"Playwright failed for {url[:80]}: {e}")
            return None, {"upstream_access": {"kind": None, "confidence": "none", "fetch_error": type(e).__name__}}

    def _clean_html(self, raw_html: str, base_url: str = "") -> str:
        """Remove scripts/styles/nav, return text only (for deep dive)."""
        if not HAS_BS4:
            import re
            text = re.sub(r"<script[^>]*>.*?</script>", "", raw_html, flags=re.DOTALL)
            text = re.sub(r"<style[^>]*>.*?</style>", "", text, flags=re.DOTALL)
            return text[:20000]

        soup = BeautifulSoup(raw_html, "html.parser")
        for tag in soup.find_all(["script", "style", "nav", "footer", "header", "iframe"]):
            tag.decompose()

        if base_url:
            from urllib.parse import urljoin
            for a in soup.find_all("a", href=True):
                if not a["href"].startswith(("http", "mailto")):
                    a["href"] = urljoin(base_url, a["href"])

        return soup.get_text(separator="\n", strip=True)[:20000]

    def _clean_html_keep_links(self, raw_html: str, base_url: str = "") -> str:
        """Remove scripts/styles but KEEP <a> tags so Gemini can see link URLs."""
        if not HAS_BS4:
            import re
            text = re.sub(r"<script[^>]*>.*?</script>", "", raw_html, flags=re.DOTALL)
            text = re.sub(r"<style[^>]*>.*?</style>", "", text, flags=re.DOTALL)
            return text[:30000]

        soup = BeautifulSoup(raw_html, "html.parser")
        # Remove noise but keep structure and links
        for tag in soup.find_all(["script", "style", "iframe", "svg", "img"]):
            tag.decompose()

        # Resolve relative links
        if base_url:
            from urllib.parse import urljoin
            for a in soup.find_all("a", href=True):
                if not a["href"].startswith(("http", "mailto")):
                    a["href"] = urljoin(base_url, a["href"])

        # Return HTML string with <a> tags intact
        return str(soup)[:30000]

    def _call_gemini(self, prompt: str) -> str:
        """Call Gemini and return raw text."""
        client = get_gemini()
        try:
            response = client.models.generate_content(
                model=GEMINI_MODEL,
                contents=prompt,
            )
            return response.text
        except AttributeError:
            # Fallback for older API style
            model = client.GenerativeModel(GEMINI_MODEL)
            response = model.generate_content(prompt)
            return response.text
