"""
Pipeline — The master orchestrator that ties adapters + extractors together.

Two modes:
  1. HARVEST: Fetch new grants from sources
  2. ENRICH: Process existing grants that lack summaries/requirements
"""

import os
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime
from typing import Optional

from .config import get_logger, get_supabase
from .adapters.base import RawGrant
from .adapters.federal import FederalAdapter
from .adapters.state import StateAdapter
from .extractors.ai_analyzer import analyze_nofo_text, generate_summary_from_description
from .extractors.pdf_parser import PDFParser
from .extractors.nofo_crawler import NOFOCrawler
from .harvest_budget import (
    HarvestUpstreamGate,
    build_harvest_budget,
    log_harvest_event,
)
from .source_registry import resolve_source_keys

logger = get_logger("pipeline")

_thread_adapter_cache = threading.local()


def _thread_adapter(adapter_alias: str):
    bucket = getattr(_thread_adapter_cache, "by_alias", None)
    if bucket is None:
        bucket = {}
        _thread_adapter_cache.by_alias = bucket
    if adapter_alias not in bucket:
        bucket[adapter_alias] = get_adapter(adapter_alias)
    return bucket[adapter_alias]


def _harvest_row_opportunity_label(raw_grant: RawGrant) -> str:
    return str((raw_grant.raw_data or {}).get("opportunity_id") or raw_grant.source_id or "?")


# ── Source Registry ──────────────────────────────────────────────────────────

ADAPTERS = {
    "federal": lambda: FederalAdapter(),
    "california": lambda: StateAdapter("ca"),
    "nevada": lambda: StateAdapter("nv"),
    "new_york": lambda: StateAdapter("ny"),
    "texas": lambda: StateAdapter("tx"),
    "florida": lambda: StateAdapter("fl"),
    "washington": lambda: StateAdapter("wa"),
}

SOURCE_KEY_TO_ADAPTER_ALIAS = {
    "grants_gov": "federal",
    "california_state_portal": "california",
    "nevada_state_portal": "nevada",
    "new_york_state_portal": "new_york",
    "texas_state_portal": "texas",
    "florida_state_portal": "florida",
    "washington_state_portal": "washington",
}

ADAPTER_ALIAS_TO_SOURCE_KEYS = {
    "federal": ["grants_gov"],
    "california": ["california_state_portal"],
    "nevada": ["nevada_state_portal"],
    "new_york": ["new_york_state_portal"],
    "texas": ["texas_state_portal"],
    "florida": ["florida_state_portal"],
    "washington": ["washington_state_portal"],
}


def get_adapter(source: str):
    """Get an adapter by source name."""
    factory = ADAPTERS.get(source)
    if not factory:
        raise ValueError(f"Unknown source: '{source}'. Available: {list(ADAPTERS.keys())}")
    return factory()


def _count_ready_grants(sb, grant_source_id: str) -> int:
    result = (
        sb.table("grant_opportunities")
        .select("id", count="exact")
        .eq("grant_source_id", grant_source_id)
        .eq("processing_state", "ready")
        .execute()
    )
    return result.count or 0


def _persist_source_run_stats(source_key: str, updates: dict, enable_on_pass: bool = False) -> None:
    sb = get_supabase()
    source_lookup = (
        sb.table("grant_sources")
        .select("id, enabled, last_run_stats")
        .eq("key", source_key)
        .limit(1)
        .execute()
    )
    rows = source_lookup.data or []
    if not rows:
        logger.warning(f"Could not persist source stats because grant_sources has no row for {source_key}")
        return

    row = rows[0]
    next_enabled = row.get("enabled", False)
    if enable_on_pass:
        if updates.get("probe_status") == "passed":
            next_enabled = True
        elif updates.get("probe_status") == "failed":
            next_enabled = False

    payload = {
        "last_run_stats": {
            **(row.get("last_run_stats") or {}),
            **updates,
            "ready_count": _count_ready_grants(sb, row["id"]),
        }
    }
    if enable_on_pass:
        payload["enabled"] = next_enabled

    sb.table("grant_sources").update(payload).eq("id", row["id"]).execute()


# ── Harvest Mode ─────────────────────────────────────────────────────────────

def harvest(
    source: str = "all",
    limit: int = 100,
    deep: bool = False,
    discovery_run_id: Optional[str] = None,
) -> dict:
    """
    Fetch new grants from one or all sources and upsert to DB.

    Args:
        source: 'federal', 'california', 'all-enabled' (recommended for prod), 'all' (every registry key), or a single key
        limit: Max grants to process per source
        deep: If True, fetch detail + parse NOFOs for each grant
        discovery_run_id: Optional Phil/run correlation id for structured logs & grant_sources stats;
            fallback env GRANT_INGEST_DISCOVERY_RUN_ID

    Returns:
        Stats dict with inserted/updated/skipped counts per source adapter.
    """
    discovery_run_resolved = (discovery_run_id or os.environ.get("GRANT_INGEST_DISCOVERY_RUN_ID") or "").strip() or None

    stats = {}
    resolved_keys = resolve_source_keys(source)
    sources = list(dict.fromkeys(SOURCE_KEY_TO_ADAPTER_ALIAS.get(key, key) for key in resolved_keys))

    for src in sources:
        logger.info(f"\n{'='*60}")
        logger.info(f"📡 HARVESTING: {src.upper()}")
        logger.info(f"{'='*60}")

        src_stats = {"inserted": 0, "updated": 0, "skipped": 0, "errors": 0}
        persist_block: dict = {}

        try:
            adapter = get_adapter(src)
            listings = adapter.fetch_listings(limit=limit)
            logger.info(f"Found {len(listings)} listings from {src}")

            budget = build_harvest_budget(
                adapter_alias=src,
                adapter_alias_to_registry_keys=ADAPTER_ALIAS_TO_SOURCE_KEYS,
            )
            batch_id = str(uuid.uuid4())
            gate = HarvestUpstreamGate(budget=budget)

            logger.info(
                "harvest_start "
                f"adapter={src} batch={batch_id} "
                f"discovery_run={discovery_run_resolved or '-'} "
                f"budget_workers={budget.max_workers} budget_rps={budget.rps} "
                f"registry_keys={list(budget.source_keys)} deep={deep}"
            )

            n_list = len(listings)
            workers = max(1, min(budget.max_workers, n_list)) if n_list else 1
            parallel_deep = deep and workers > 1 and n_list > 1

            def _detail_one(grant_row: RawGrant) -> RawGrant:
                opp_label = _harvest_row_opportunity_label(grant_row)
                t0 = time.perf_counter()
                if not gate.allow_detail_fetch():
                    log_harvest_event(
                        adapter_alias=src,
                        batch_id=batch_id,
                        discovery_run_id=discovery_run_resolved,
                        stage="fetch_detail",
                        opportunity_id=opp_label,
                        duration_ms=int((time.perf_counter() - t0) * 1000),
                        ok=False,
                        extra="circuit_open",
                    )
                    return grant_row
                gate.throttle_spacing()
                try:
                    enriched = _thread_adapter(src).fetch_detail(grant_row)
                    gate.note_success()
                    log_harvest_event(
                        adapter_alias=src,
                        batch_id=batch_id,
                        discovery_run_id=discovery_run_resolved,
                        stage="fetch_detail",
                        opportunity_id=opp_label,
                        duration_ms=int((time.perf_counter() - t0) * 1000),
                        ok=True,
                    )
                    return enriched
                except Exception as exc:
                    gate.note_failure_maybe_trip(exc)
                    log_harvest_event(
                        adapter_alias=src,
                        batch_id=batch_id,
                        discovery_run_id=discovery_run_resolved,
                        stage="fetch_detail",
                        opportunity_id=opp_label,
                        duration_ms=int((time.perf_counter() - t0) * 1000),
                        ok=False,
                        extra=type(exc).__name__,
                    )
                    logger.error(f"  fetch_detail failed ({opp_label}): {exc}")
                    return grant_row

            if deep:
                if parallel_deep:
                    with ThreadPoolExecutor(max_workers=workers) as pool:
                        future_to_idx = {
                            pool.submit(_detail_one, g): i for i, g in enumerate(listings)
                        }
                        enriched_list = list(listings)
                        for fut in as_completed(future_to_idx):
                            idx = future_to_idx[fut]
                            try:
                                enriched_list[idx] = fut.result()
                            except Exception as exc:  # pragma: no cover - defensive
                                logger.error(f"Unexpected future error at {idx}: {exc}")
                                enriched_list[idx] = listings[idx]
                        listings = enriched_list
                elif n_list:
                    listings = [_detail_one(g) for g in listings]

            harvest_gate_stats = gate.stats_payload()
            harvest_gate_stats.update(
                {
                    "harvest_batch_id": batch_id,
                    "harvest_budget_workers": budget.max_workers,
                    "harvest_budget_rps": budget.rps,
                }
            )
            if discovery_run_resolved:
                harvest_gate_stats["harvest_discovery_run_id"] = discovery_run_resolved

            persist_block = harvest_gate_stats

            for i, raw_grant in enumerate(listings):
                try:
                    result = adapter.upsert_to_db(raw_grant)
                    src_stats[result] = src_stats.get(result, 0) + 1

                    if (i + 1) % 25 == 0:
                        logger.info(
                            f"  Progress: {i+1}/{len(listings)} "
                            f"(+{src_stats['inserted']} new, "
                            f"~{src_stats['updated']} updated)"
                        )

                except Exception as e:
                    src_stats["errors"] += 1
                    logger.error(f"  Failed to process '{raw_grant.title[:50]}': {e}")

        except Exception as e:
            logger.error(f"Source '{src}' failed: {e}")
            src_stats["errors"] += 1

        stats[src] = src_stats
        harvest_status = "completed" if src_stats["errors"] == 0 else "completed_with_errors"

        for source_key in ADAPTER_ALIAS_TO_SOURCE_KEYS.get(src, []):
            _persist_source_run_stats(
                source_key,
                {
                    "harvest_status": harvest_status,
                    "harvest_checked_at": datetime.utcnow().isoformat(),
                    "inserted": src_stats["inserted"],
                    "updated": src_stats["updated"],
                    "failed": src_stats["errors"],
                    "error_summary": None if src_stats["errors"] == 0 else f"{src_stats['errors']} record(s) failed during harvest.",
                    **persist_block,
                },
            )
        logger.info(f"✅ {src}: +{src_stats['inserted']} new, "
                     f"~{src_stats['updated']} updated, "
                     f"{src_stats['skipped']} skipped, "
                     f"{src_stats['errors']} errors")

    return stats


def probe_sources(source: str = "all", sample_size: int = 10) -> dict:
    """Probe registry sources before enabling them for production sync."""
    results = {}
    resolved_keys = resolve_source_keys(source)
    alias_to_adapter = {
        "california_state_portal": ("ca", "california"),
        "nevada_state_portal": ("nv", "nevada"),
        "new_york_state_portal": ("ny", "new_york"),
        "texas_state_portal": ("tx", "texas"),
        "florida_state_portal": ("fl", "florida"),
        "washington_state_portal": ("wa", "washington"),
    }

    for source_key in resolved_keys:
        if source_key == "grants_gov":
            fed = FederalAdapter()
            probe_metric = fed.probe_upstream(source_key)
            probe_ok = probe_metric.get("probe_ok") and probe_metric.get("probe_status") == "passed"
            probe_result = {
                "passed": bool(probe_ok),
                "probe_status": probe_metric.get("probe_status", "failed"),
                "listing_count": probe_metric.get("listing_count"),
                "normalized_count": probe_metric.get("normalized_count"),
                "error_summary": probe_metric.get("error_summary"),
            }
            results[source_key] = probe_result
            _persist_source_run_stats(
                source_key,
                {
                    "probe_status": probe_metric.get("probe_status"),
                    "probe_ok": probe_ok,
                    "probe_latency_ms": probe_metric.get("probe_latency_ms"),
                    "probe_sample_count": probe_metric.get("probe_sample_count"),
                    "probe_error_class": probe_metric.get("error_class"),
                    "probe_checked_at": datetime.utcnow().isoformat(),
                    "error_summary": probe_metric.get("error_summary"),
                },
                enable_on_pass=True,
            )
            continue

        state_info = alias_to_adapter.get(source_key)
        if not state_info:
            continue

        state_code, adapter_name = state_info
        t_probe = time.perf_counter()
        adapter = StateAdapter(state_code)
        probe_result = adapter.probe(sample_size=sample_size)
        probe_latency_ms = int((time.perf_counter() - t_probe) * 1000)
        results[source_key] = {
            **probe_result,
            "adapter_name": adapter_name,
        }
        _persist_source_run_stats(
            source_key,
            {
                "probe_status": probe_result["probe_status"],
                "probe_ok": bool(probe_result.get("passed")),
                "probe_latency_ms": probe_latency_ms,
                "probe_sample_count": probe_result.get("normalized_count"),
                "probe_checked_at": datetime.utcnow().isoformat(),
                "error_summary": probe_result["error_summary"],
                "upstream_access_summary": probe_result.get("upstream_access_summary"),
            },
            enable_on_pass=True,
        )

    return results


# ── Enrich Mode ──────────────────────────────────────────────────────────────

def enrich(limit: int = 50, source: Optional[str] = None, deep: bool = False, force: bool = False) -> dict:
    """
    Enrich existing grants that are missing summary/key_requirements.

    This is the key function — it processes grants ALREADY IN THE DB
    and fills in missing data from their NOFOs.

    Args:
        limit: Max grants to process
        source: Optional filter by source (e.g., 'grants_gov')
        deep: If True, attempt PDF parsing for each grant
        force: If True, re-enrich even grants that already have summaries

    Returns:
        Stats dict.
    """
    sb = get_supabase()
    pdf_parser = PDFParser() if deep else None

    stats = {
        "processed": 0,
        "enriched": 0,
        "skipped": 0,
        "errors": 0,
        "summaries_added": 0,
        "requirements_added": 0,
    }

    logger.info(f"\n{'='*60}")
    logger.info(f"🔬 ENRICHING existing grants (limit={limit}, deep={deep}, force={force})")
    logger.info(f"{'='*60}")

    columns = (
        "id, title, funder_name, description, source, source_id, "
        "summary, key_requirements, additional_info_url, "
        "enrichment_status, solicitation_pdf_url, nofo_file_url, full_text_content"
    )
    base = sb.table("grant_opportunities").select(columns)

    if force:
        query = (
            base.or_("enrichment_status.eq.partial,ai_grant_summary.is.null")
            .order("posted_date", desc=True)
            .limit(limit)
        )
    else:
        query = (
            base.or_(
                "summary.is.null,"
                "key_requirements.is.null,"
                "enrichment_status.eq.pending",
            )
            .order("posted_date", desc=True)
            .limit(limit)
        )

    if source:
        query = query.eq("source", source)

    result = query.execute()
    grants = result.data or []

    logger.info(f"Found {len(grants)} grants needing enrichment")

    for i, grant in enumerate(grants):
        stats["processed"] += 1
        grant_id = grant["id"]
        title = grant.get("title", "Untitled")
        description = grant.get("description", "")
        additional_info_url = grant.get("additional_info_url")
        full_text = grant.get("full_text_content", "")

        logger.info(f"\n[{i+1}/{len(grants)}] Processing: {title[:60]}")

        updates = {}

        try:
            # ── Strategy 1: Full NOFO text already exists ──
            if full_text and len(full_text) > 500:
                logger.info(f"  📄 Analyzing existing full text ({len(full_text)} chars)")
                enrichment = analyze_nofo_text(
                    text=full_text,
                    title=title,
                    funder=grant.get("funder_name", "Unknown"),
                )
                if enrichment:
                    updates = _enrichment_to_updates(enrichment)

            # ── Strategy 1.5: NOFOCrawler — for grants_gov grants with source_id ──
            # This is the main fix: grants from the v1 fallback path have no
            # description and no working additional_info_url. NOFOCrawler uses
            # the numeric source_id to query the Grants.gov REST API directly.
            # We run this if we are missing the summary OR missing the NOFO URL.
            missing_text = not updates.get("summary")
            if missing_text or not grant.get("solicitation_pdf_url"):
                source = grant.get("source", "")
                source_id = grant.get("source_id", "")
                if source_id and source in ("grants_gov", "federal"):
                    logger.info(f"  NOFOCrawler: searching for NOFO (source_id={source_id})")

                    crawler = NOFOCrawler()
                    pdf_url = crawler.find_nofo_pdf(
                        source_id=str(source_id),
                        opportunity_id=None,
                        additional_info_url=additional_info_url
                            if additional_info_url and not additional_info_url.startswith("mailto:")
                            else None,
                    )
                    if pdf_url:
                        logger.info(f"  📥 NOFOCrawler found PDF: {pdf_url[:60]}")
                        updates["solicitation_pdf_url"] = pdf_url
                        updates["nofo_file_url"] = pdf_url

                        if missing_text:
                            if pdf_parser is None:
                                pdf_parser = PDFParser()
                            parsed = pdf_parser.parse_pdf_url(pdf_url)
                            if parsed["parse_success"] and parsed["markdown"]:
                                enrichment = analyze_nofo_text(
                                    text=parsed["markdown"],
                                    title=title,
                                    funder=grant.get("funder_name", "Unknown"),
                                )
                                if enrichment:
                                    enrichment.solicitation_pdf_url = pdf_url
                                    updates.update(_enrichment_to_updates(enrichment))

            # ── Strategy 2: Deep mode — find and parse NOFO PDF via additional_info_url ──
            elif deep and pdf_parser and additional_info_url and not additional_info_url.startswith("mailto:") and not grant.get("solicitation_pdf_url"):
                logger.info(f"  🔍 Deep mode: looking for NOFO at {additional_info_url[:60]}")
                pdf_url = pdf_parser.find_pdf_link(additional_info_url, max_hops=2)
                if pdf_url:
                    logger.info(f"  📥 Deep mode PDF found: {pdf_url[:60]}")
                    updates["solicitation_pdf_url"] = pdf_url
                    updates["nofo_file_url"] = pdf_url

                    parsed = pdf_parser.parse_pdf_url(pdf_url)
                    if parsed["parse_success"] and parsed["markdown"]:
                        enrichment = analyze_nofo_text(
                            text=parsed["markdown"],
                            title=title,
                            funder=grant.get("funder_name", "Unknown"),
                        )
                        if enrichment:
                            enrichment.solicitation_pdf_url = pdf_url
                            updates.update(_enrichment_to_updates(enrichment))
                else:
                    logger.info(f"  ⚠️ No PDF found at additional_info_url")

            # ── Strategy 2.5: Scrape the additional_info_url webpage ──
            if not updates.get("summary") or not updates.get("key_requirements") or not grant.get("solicitation_pdf_url"):
                scrape_url = additional_info_url
                # For federal grants with mailto: URLs, construct the Grants.gov detail page
                if (not scrape_url or scrape_url.startswith("mailto:")) and grant.get("source") == "grants_gov":
                    source_id = grant.get("source_id", "")
                    if source_id:
                        scrape_url = f"https://www.grants.gov/search-results-detail/{source_id}"
                        logger.info(f"  🏛️ Constructed Grants.gov URL from source_id: {source_id}")

                if scrape_url and not scrape_url.startswith("mailto:"):
                    page_text = _scrape_page_text(scrape_url)
                    if page_text and len(page_text) > 200:
                        logger.info(f"  🌐 Scraped page text ({len(page_text)} chars)")

                        # Use full analyzer if we are missing key requirements
                        if not updates.get("key_requirements") and not grant.get("key_requirements"):
                            logger.info(f"  🤖 Running full analysis on webpage text")
                            enrichment = analyze_nofo_text(
                                text=page_text[:15000],
                                title=title,
                                funder=grant.get("funder_name", "Unknown"),
                            )
                            if enrichment:
                                updates.update(_enrichment_to_updates(enrichment))
                        elif not updates.get("summary"):
                            logger.info(f"  💬 Generating just summary from webpage text")
                            summary = generate_summary_from_description(
                                description=page_text[:3000],
                                title=title,
                                funder=grant.get("funder_name", "Unknown"),
                            )
                            if summary:
                                updates["summary"] = summary
                                updates["ai_grant_summary"] = summary

                        # Use the webpage itself as the NOFO if No PDF was ever found
                        if not updates.get("solicitation_pdf_url") and not grant.get("solicitation_pdf_url"):
                            logger.info(f"  📄 Setting NOFO URL to scraped webpage: {scrape_url[:60]}")
                            updates["solicitation_pdf_url"] = scrape_url
                            updates["nofo_file_url"] = scrape_url

            # ── Strategy 3: Generate summary from description alone ──
            if not updates.get("summary") and description and len(description) > 100:
                logger.info(f"  💬 Generating summary from description ({len(description)} chars)")
                summary = generate_summary_from_description(
                    description=description,
                    title=title,
                    funder=grant.get("funder_name", "Unknown"),
                )
                if summary:
                    updates["summary"] = summary
                    updates["ai_grant_summary"] = summary

            # ── Apply updates ──
            if updates:
                updates["enrichment_status"] = "complete"
                updates["last_updated"] = datetime.now().isoformat()

                sb.table("grant_opportunities").update(updates).eq("id", grant_id).execute()

                stats["enriched"] += 1
                if "summary" in updates:
                    stats["summaries_added"] += 1
                if "key_requirements" in updates:
                    stats["requirements_added"] += 1

                logger.info(f"  ✅ Enriched ({len(updates)} fields updated)")
            else:
                stats["skipped"] += 1
                # Mark as failed so we don't keep retrying
                sb.table("grant_opportunities").update({
                    "enrichment_status": "partial",
                }).eq("id", grant_id).execute()
                logger.info(f"  ⏭️ Skipped (no enrichable content found)")

        except Exception as e:
            stats["errors"] += 1
            logger.error(f"  ❌ Error: {e}")
            try:
                sb.table("grant_opportunities").update({
                    "enrichment_status": "failed",
                }).eq("id", grant_id).execute()
            except Exception as mark_err:
                logger.error(f"  ❌ Could not mark grant {grant_id} as failed: {mark_err}")

        # Rate limit: don't hammer Gemini
        if stats["enriched"] > 0 and stats["enriched"] % 10 == 0:
            logger.info(f"  ⏳ Cooling down (10 enriched, pausing 5s)")
            time.sleep(5)

    logger.info(f"\n{'='*60}")
    logger.info(f"📊 ENRICHMENT COMPLETE")
    logger.info(f"   Processed: {stats['processed']}")
    logger.info(f"   Enriched:  {stats['enriched']}")
    logger.info(f"   Summaries: {stats['summaries_added']}")
    logger.info(f"   Requirements: {stats['requirements_added']}")
    logger.info(f"   Skipped:   {stats['skipped']}")
    logger.info(f"   Errors:    {stats['errors']}")
    logger.info(f"{'='*60}")

    return stats


# ── Helpers ──────────────────────────────────────────────────────────────────

def _enrichment_to_updates(enrichment) -> dict:
    """Convert an EnrichmentResult to a dict of DB column updates."""
    updates = {}

    if enrichment.summary:
        updates["summary"] = enrichment.summary[:500]
    if enrichment.ai_grant_summary:
        updates["ai_grant_summary"] = enrichment.ai_grant_summary[:1000]
    if enrichment.key_requirements:
        updates["key_requirements"] = enrichment.key_requirements
    if enrichment.hidden_requirements:
        updates["hidden_requirements"] = enrichment.hidden_requirements
    if enrichment.eligibility_criteria:
        updates["eligibility_criteria"] = enrichment.eligibility_criteria[:2000]
    if enrichment.required_documents:
        updates["required_documents"] = enrichment.required_documents
    if enrichment.solicitation_parsed:
        updates["solicitation_parsed"] = enrichment.solicitation_parsed
    if enrichment.solicitation_pdf_url:
        updates["solicitation_pdf_url"] = enrichment.solicitation_pdf_url
    if enrichment.nofo_raw_text:
        updates["full_text_content"] = enrichment.nofo_raw_text[:100000]
    if enrichment.reporting_deadlines:
        updates["reporting_deadlines"] = enrichment.reporting_deadlines
    if enrichment.post_award_requirements:
        updates["post_award_requirements"] = enrichment.post_award_requirements

    return updates


def _scrape_page_text(url: str) -> Optional[str]:
    """Scrape a grant page and extract text content for summary generation."""
    import requests
    try:
        resp = requests.get(url, timeout=20, headers={
            "User-Agent": "Mozilla/5.0 MindLight Grant Ingestor"
        })
        if resp.status_code != 200:
            return None

        try:
            from bs4 import BeautifulSoup
            soup = BeautifulSoup(resp.text, "html.parser")
            # Remove noise
            for tag in soup.find_all(["script", "style", "nav", "footer", "header"]):
                tag.decompose()
            text = soup.get_text(separator="\n", strip=True)
        except ImportError:
            import re
            text = re.sub(r'<[^>]+>', ' ', resp.text)
            text = re.sub(r'\s+', ' ', text).strip()

        return text[:5000] if text and len(text) > 100 else None
    except Exception as e:
        logger.debug(f"Scrape failed for {url[:50]}: {e}")
        return None


# ── Status ───────────────────────────────────────────────────────────────────

def status() -> dict:
    """Get current grant database statistics."""
    sb = get_supabase()

    total = sb.table("grant_opportunities").select("id", count="exact").execute()
    with_summary = sb.table("grant_opportunities").select("id", count="exact").not_.is_("summary", "null").execute()
    with_reqs = sb.table("grant_opportunities").select("id", count="exact").not_.is_("key_requirements", "null").execute()
    pending = sb.table("grant_opportunities").select("id", count="exact").eq("enrichment_status", "pending").execute()

    return {
        "total_grants": total.count,
        "with_summary": with_summary.count,
        "with_requirements": with_reqs.count,
        "pending_enrichment": pending.count,
        "pct_enriched": round((with_summary.count / max(total.count, 1)) * 100, 1),
    }
