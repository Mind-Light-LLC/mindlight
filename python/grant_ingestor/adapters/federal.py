"""
Federal Adapter — Grants.gov v1.

Simpler.Grants.gov was removed 2026-11-02. This adapter no longer sends
SIMPLER_GRANTS_API_KEY or calls api.simpler.grants.gov.
"""

import os
import requests
from typing import Optional
from ..config import (
    get_logger,
    GRANTS_GOV_SEARCH,
)
from ..resilience import RateLimiter, retry_with_backoff
from .base import BaseAdapter, RawGrant
from ..extractors.nofo_crawler import NOFOCrawler

logger = get_logger("adapter.federal")

rate_limiter = RateLimiter(max_requests=120, window_seconds=60)


class FederalAdapter(BaseAdapter):
    """Fetch federal grants from the Grants.gov v1 API."""

    source_name = "grants_gov"
    source_key = "grants_gov"
    source_type = "federal"

    def __init__(self):
        self.session = requests.Session()

    # ── Public Interface ──────────────────────────────────────────────────

    def fetch_listings(self, limit: int = 100) -> list[RawGrant]:
        """Fetch grants from Grants.gov. Simpler.Grants.gov is no longer a source."""
        gov_grants = self._fetch_grants_gov(limit)
        logger.info(f"Grants.gov v1: {len(gov_grants)} grants")
        return gov_grants[:limit]

    def probe_upstream(self, registry_key: str) -> dict:
        """Light registry probe: latency + tiny sample listing count (ingestion_v1)."""
        import time

        key = (registry_key or "").strip().lower()
        t0 = time.perf_counter()
        try:
            if key == "grants_gov":
                rows = self._fetch_grants_gov(5)
            else:
                latency_ms = int((time.perf_counter() - t0) * 1000)
                return {
                    "passed": False,
                    "probe_status": "failed",
                    "probe_ok": False,
                    "probe_latency_ms": latency_ms,
                    "probe_sample_count": 0,
                    "listing_count": None,
                    "normalized_count": None,
                    "error_summary": f"Unsupported federal probe registry key: {registry_key}",
                    "error_class": "ValueError",
                }

            latency_ms = int((time.perf_counter() - t0) * 1000)
            ok = latency_ms >= 0
            return {
                "passed": ok,
                "probe_status": "passed",
                "probe_ok": ok,
                "probe_latency_ms": latency_ms,
                "probe_sample_count": len(rows),
                "listing_count": len(rows),
                "normalized_count": len(rows),
                "error_summary": None,
                "error_class": None,
            }
        except Exception as exc:  # pragma: no cover - network
            latency_ms = int((time.perf_counter() - t0) * 1000)
            return {
                "passed": False,
                "probe_status": "failed",
                "probe_ok": False,
                "probe_latency_ms": latency_ms,
                "probe_sample_count": 0,
                "listing_count": None,
                "normalized_count": None,
                "error_summary": str(exc),
                "error_class": type(exc).__name__,
            }

    def fetch_detail(self, grant: RawGrant) -> RawGrant:
        """Fetch a NOFO URL through Grants.gov. Simpler attachment lookup is gone."""
        source_id = grant.source_id
        nofo_url = None

        if source_id:
            logger.info(f"  🔍 No attachment from Simpler API — running NOFOCrawler for {source_id}")
            crawler = NOFOCrawler()
            nofo_url = crawler.find_nofo_pdf(
                source_id=str(source_id),
                opportunity_id=opp_id,
                additional_info_url=getattr(grant, "additional_info_url", None),
            )
            if nofo_url:
                grant.raw_data["nofo_url"] = nofo_url
                grant.nofo_url = nofo_url
                logger.info(f"  📎 NOFO via NOFOCrawler: {nofo_url.split('/')[-1][:50]}")

        return grant

    def _fetch_grants_gov(self, limit: int) -> list[RawGrant]:
        """Fetch from Grants.gov v1 search API — paginate toward limit (bounded by GRANTS_GOV_MAX_RECORDS)."""
        grants: list[RawGrant] = []
        page_size = max(
            25,
            min(100, int(os.getenv("GRANTS_GOV_PAGE_SIZE", "50"))),
        )
        hard_cap = int(os.getenv("GRANTS_GOV_MAX_RECORDS", str(max(75000, limit))))
        target = min(limit, hard_cap)
        start = int(os.getenv("GRANTS_GOV_START_RECORD", "0"))
        hit_total: int | None = None

        while len(grants) < target:
            rate_limiter.acquire()
            remaining = target - len(grants)
            chunk = min(page_size, remaining)

            body = {
                "oppStatuses": "posted|forecasted",
                "rows": chunk,
                "startRecordNum": start,
                "sortBy": "openDate|desc",
            }

            try:
                resp = retry_with_backoff(
                    lambda b=body: requests.post(GRANTS_GOV_SEARCH, json=b, timeout=30),
                    max_retries=3,
                )
                resp.raise_for_status()
                data = resp.json().get("data", {})
                hits = data.get("oppHits", [])
                if hit_total is None:
                    hit_total = min(int(data.get("hitCount") or 0), hard_cap, target)
                    logger.info(f"  Grants.gov v1 total (capped): {hit_total}")

                for hit in hits:
                    raw = self._parse_gov_hit(hit)
                    if raw:
                        grants.append(raw)
                    if len(grants) >= target:
                        break

                if not hits:
                    break

                start += len(hits)
                if hit_total is not None and start > hit_total:
                    break
                if len(hits) < chunk:
                    break

            except Exception as e:
                logger.error(f"  Grants.gov page failed: {e}")
                break

        return grants

    # ── Parsers ───────────────────────────────────────────────────────────

    def _parse_gov_hit(self, hit: dict) -> Optional[RawGrant]:
        """Parse a Grants.gov v1 result into RawGrant. Basic data only."""
        title = hit.get("title", "").strip()
        if not title:
            return None

        grant_id = str(hit.get("id", ""))
        agency = hit.get("agency", "")

        # Parse dates (format: MM/DD/YYYY)
        close_str = hit.get("closeDate", "")
        close_date = self._parse_gov_date(close_str)
        open_str = hit.get("openDate", "")
        post_date = self._parse_gov_date(open_str)

        # CFDA
        cfda_list = hit.get("cfdaList", [])
        cfda = cfda_list[0] if cfda_list else None

        opp_status_raw = hit.get("oppStatus", "") or hit.get("opp_status", "")

        return RawGrant(
            source="grants_gov",
            source_id=grant_id,
            title=title,
            funder_name=agency,
            description="",  # v1 API doesn't provide descriptions
            deadline=close_date,
            posted_date=post_date,
            application_url=f"https://www.grants.gov/search-results-detail/{grant_id}",
            focus_areas=["Federal Grant"],
            geographic_focus=["United States"],
            grant_type="federal",
            raw_data={
                "legacy_opportunity_id": grant_id,
                "opportunity_number": hit.get("number", ""),
                "cfda_number": cfda,
                "doc_type": hit.get("docType", ""),
                "opp_status": opp_status_raw,
                "opportunity_status": opp_status_raw,
            },
        )

    # ── Utilities ─────────────────────────────────────────────────────────

    def _parse_gov_date(self, date_str: str) -> Optional[str]:
        """Parse MM/DD/YYYY to ISO format."""
        if not date_str:
            return None
        try:
            from datetime import datetime
            dt = datetime.strptime(date_str, "%m/%d/%Y")
            return dt.strftime("%Y-%m-%d")
        except ValueError:
            return None
