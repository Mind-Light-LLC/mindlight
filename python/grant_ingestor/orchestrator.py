"""
High-throughput Grant Orchestrator

Pulls unverified grants from the database, runs them through the extraction
and dual-AI verification pipeline, and updates their states.

States:
  discovered    -> Newly inserted from APIs
  fetching_docs -> Downloading NOFOs/RFPs
  analyzing     -> AI extracting summary & requirements
  verifying     -> AI Auditor checking accuracy
  ready         -> Survived all checks, visible to users
  failed        -> Failed a quality gate
"""

import asyncio
import argparse
from typing import List, Dict

from .config import get_logger, get_supabase
from .adapters.base import RawGrant
from .adapters.federal import FederalAdapter
from .extractors.ai_analyzer import analyze_nofo_text, generate_summary_from_description, verify_analysis
from .extractors.pdf_parser import PDFParser
from .extractors.nofo_crawler import NOFOCrawler
from .solicitation_gate import solicitation_fields_from_db_urls

logger = get_logger("orchestrator")


class Orchestrator:
    def __init__(self):
        self.sb = get_supabase()
        self.batch_size = 10

    async def run(self, max_runs: int = None):
        """Main orchestrator loop."""
        logger.info("🚀 Starting Grant Orchestrator")
        runs = 0

        while True:
            if max_runs and runs >= max_runs:
                break

            runs += 1
            grants = self._fetch_pending_grants()

            if not grants:
                logger.info("💤 No pending grants. Sleeping...")
                await asyncio.sleep(10)
                continue

            logger.info(f"🔄 Processing batch of {len(grants)} grants...")

            # We process them sequentially here to avoid rate limits,
            # but ideally this is an asyncio.gather in a heavily scaled environment.
            for row in grants:
                await self._process_grant(row)

            logger.info("✅ Batch complete.")
            await asyncio.sleep(2)

    def _fetch_pending_grants(self) -> List[Dict]:
        """Fetch grants that need orchestration. Also re-queues partial/failed grants."""
        # Active pipeline grants
        active = self.sb.table("grant_opportunities").select(
            "id, title, description, source_id, source, amount_min, amount_max, deadline, processing_state"
        ).in_("processing_state", ["discovered", "fetching_docs", "analyzing", "verifying"])\
         .order("posted_date", desc=True)\
         .limit(self.batch_size)\
         .execute()

        results = active.data or []

        # Also re-queue failed grants with enrichment_status=partial so they get another shot
        if len(results) < self.batch_size:
            requeue_limit = self.batch_size - len(results)
            stale = self.sb.table("grant_opportunities").select(
                "id, title, description, source_id, source, amount_min, amount_max, deadline, processing_state"
            ).eq("processing_state", "failed")\
             .eq("enrichment_status", "partial")\
             .order("posted_date", desc=True)\
             .limit(requeue_limit)\
             .execute()

            if stale.data:
                # Reset their state so the orchestrator will try again
                stale_ids = [g["id"] for g in stale.data]
                self.sb.table("grant_opportunities").update({
                    "processing_state": "fetching_docs",
                    "dead_letter_reason": None,
                }).in_("id", stale_ids).execute()

                for g in stale.data:
                    g["processing_state"] = "fetching_docs"

                results += stale.data
                logger.info(f"  ↻ Re-queued {len(stale.data)} partial/failed grants for retry")

        return results

    async def _process_grant(self, row: Dict):
        """Run a single grant through the state machine."""
        grant_id = row['id']
        state = row['processing_state']

        try:
            # Each transition function returns the NEXT state to execute.
            # If it returns "failed" or a state that isn't in the next `if` block,
            # the cascade stops for this grant and it'll be picked up next loop if pending.

            if state in ("discovered", "fetching_docs"):
                state = await self._transition_to_fetching_docs(row)

            if state == "analyzing":
                state = await self._transition_to_analyzing(row)

            if state == "verifying":
                state = await self._transition_to_verifying(row)

            if state == "ready":
                state = await self._transition_to_ready(row)

        except Exception as e:
            logger.error(f"❌ Unhandled error processing grant {grant_id}: {e}")
            self._fail_grant(grant_id, f"Unhandled error: {str(e)}")

    # ── State Transitions ─────────────────────────────────────────────────

    async def _transition_to_fetching_docs(self, row: Dict) -> str:
        """Fetch NOFO documents and extract text."""
        grant_id = row['id']
        self._update_state(grant_id, "fetching_docs")

        source = row.get("source")

        # We need to construct a RawGrant to pass to the adapter
        grant_record = self.sb.table("grant_opportunities").select("*").eq("id", grant_id).single().execute()
        grant_data = grant_record.data

        raw_grant = RawGrant(
            source=grant_data['source'],
            source_id=grant_data['source_id'],
            title=grant_data['title'],
            funder_name=grant_data['funder_name'],
            grant_type=grant_data['grant_type'],
            additional_info_url=grant_data.get('additional_info_url'),
            raw_data=dict(grant_data.get('solicitation_parsed') or {}),
        )

        # Use adapter to fetch detail (includes NOFOCrawler fallback internally)
        if source in ['grants_gov', 'federal']:
            adapter = FederalAdapter()
            raw_grant = adapter.fetch_detail(raw_grant)

        update_data = {
            "additional_info_text": grant_data.get("description", "")
        }

        # Save any new URLs found during fetch_detail / NOFOCrawler
        if getattr(raw_grant, 'nofo_url', None):
            update_data['nofo_file_url'] = raw_grant.nofo_url
            update_data['solicitation_pdf_url'] = raw_grant.nofo_url

        if getattr(raw_grant, 'application_url', None) or raw_grant.raw_data.get('apply_url'):
            update_data['application_url'] = getattr(raw_grant, 'application_url', None) or raw_grant.raw_data.get('apply_url')

        self.sb.table("grant_opportunities").update(update_data).eq("id", grant_id).execute()

        # If still no NOFO after adapter, run NOFOCrawler standalone as last resort
        existing_nofo = grant_data.get("nofo_file_url") or grant_data.get("solicitation_pdf_url")
        if not update_data.get('nofo_file_url') and not existing_nofo:
            source_id = grant_data.get('source_id')
            additional_info_url = grant_data.get('additional_info_url')
            if source_id and source in ['grants_gov', 'federal']:
                logger.info(f"  Orchestrator: running standalone NOFOCrawler for {source_id}")

                crawler = NOFOCrawler()
                pdf_url = crawler.find_nofo_pdf(
                    source_id=str(source_id),
                    opportunity_id=None,
                    additional_info_url=additional_info_url
                        if additional_info_url and not additional_info_url.startswith('mailto:')
                        else None,
                )
                if pdf_url:
                    self.sb.table("grant_opportunities").update({
                        "nofo_file_url": pdf_url,
                        "solicitation_pdf_url": pdf_url,
                    }).eq("id", grant_id).execute()
                    logger.info(f"  📎 Standalone NOFOCrawler found: {pdf_url[:60]}")

        urls_snap = (
            self.sb.table("grant_opportunities")
            .select("solicitation_pdf_url,nofo_file_url")
            .eq("id", grant_id)
            .single()
            .execute()
            .data
            or {}
        )
        promo = solicitation_fields_from_db_urls(
            solicitation_pdf_url=urls_snap.get("solicitation_pdf_url"),
            nofo_file_url=urls_snap.get("nofo_file_url"),
        )
        if promo:
            self.sb.table("grant_opportunities").update(promo).eq("id", grant_id).execute()

        return "analyzing"

    async def _transition_to_analyzing(self, row: Dict) -> str:
        """Extract summary and requirements from the text."""
        grant_id = row['id']
        self._update_state(grant_id, "analyzing")

        text_source = self.sb.table("grant_opportunities").select(
            "additional_info_text, description, nofo_file_url, solicitation_pdf_url, "
            "full_text_content, summary, nofo_file_hash"
        ).eq("id", grant_id).execute()

        data = text_source.data[0]
        pdf_url = data.get("nofo_file_url") or data.get("solicitation_pdf_url")
        text = None

        if pdf_url:
            from ..pdf_fingerprint import sha256_pdf_url
            digest, blob = sha256_pdf_url(pdf_url)
            existing_hash = data.get("nofo_file_hash")
            existing_full = data.get("full_text_content")
            if (
                digest
                and existing_hash
                and digest == existing_hash
                and existing_full
                and len(existing_full) > 100
            ):
                logger.info(
                    f"  ⏭️ NOFO PDF unchanged (sha256 match), reusing stored text ({len(existing_full)} chars)"
                )
                text = existing_full
            else:
                import tempfile
                import os as _os

                if blob and len(blob) > 100:
                    tmp_path = None
                    try:
                        fd, tmp_path = tempfile.mkstemp(suffix=".pdf")
                        with _os.fdopen(fd, "wb") as tmp:
                            tmp.write(blob)
                        pdf_parser = PDFParser()
                        parse_result = pdf_parser.parse_local_file(tmp_path)
                        if parse_result.get("parse_success"):
                            text = parse_result.get("markdown")
                            self.sb.table("grant_opportunities").update({
                                "nofo_file_hash": digest,
                            }).eq("id", grant_id).execute()
                            logger.info(
                                f"    ✅ PDF parsed from bytes. {len(text or '')} chars extracted."
                            )
                    finally:
                        if tmp_path:
                            try:
                                _os.unlink(tmp_path)
                            except OSError:
                                # Best-effort temp-file cleanup; a leftover tmp PDF is harmless.
                                pass

                if not text:
                    logger.info(f"  📄 Docling: Extracting text from native PDF -> {pdf_url.split('/')[-1]}")
                    pdf_parser = PDFParser()
                    parse_result = pdf_parser.parse_pdf_url(pdf_url)
                    if parse_result.get("parse_success"):
                        text = parse_result.get("markdown")
                        if digest:
                            self.sb.table("grant_opportunities").update({
                                "nofo_file_hash": digest,
                            }).eq("id", grant_id).execute()
                        logger.info(
                            f"    ✅ PDF parsed successfully. {len(text or '')} chars extracted."
                        )
                    else:
                        logger.warning(
                            f"    ⚠️ PDF parsing failed. Falling back to API description. "
                            f"Error: {parse_result.get('parse_error')}"
                        )

        if not text:
            text = data.get("additional_info_text") or data.get("description")

        if not text or len(text) < 50:
            self._fail_grant(grant_id, "Insufficient text for analysis.")
            return "failed"

        logger.info(f"  🧠 AI Analysis Pass 1: Extracting data for '{row['title'][:30]}...'")

        # Pass 1 Extractor
        result = analyze_nofo_text(text=text, title=row["title"])

        if not result or not result.summary:
            # Fallback to simple summary if full analysis fails
            summary = generate_summary_from_description(text, row["title"], "Unknown")
            if not summary:
                self._fail_grant(grant_id, "AI extraction failed completely.")
                return "failed"

            self.sb.table("grant_opportunities").update({
                "summary": summary,
                "ai_grant_summary": summary,
                "enrichment_status": "partial"
            }).eq("id", grant_id).execute()
        else:
            self.sb.table("grant_opportunities").update({
                "summary": result.summary,
                "ai_grant_summary": result.summary,
                "category": result.category,
                "key_requirements": result.key_requirements,
                "hidden_requirements": result.hidden_requirements,
                "required_documents": result.required_documents,
                "eligibility_criteria": result.eligibility_criteria,
                "solicitation_parsed": result.solicitation_parsed,
                "award_notification_date": result.award_notification_date,
                "project_start_date": result.project_start_date,
                "project_end_date": result.project_end_date,
                "reporting_deadlines": result.reporting_deadlines,
                "post_award_requirements": result.post_award_requirements,
                "full_text_content": result.nofo_raw_text,
                "enrichment_status": "complete"
            }).eq("id", grant_id).execute()

        return "verifying"

    async def _transition_to_verifying(self, row: Dict) -> str:
        """Run the AI Auditor to check Pass 1 output."""
        grant_id = row['id']
        self._update_state(grant_id, "verifying")

        data = self.sb.table("grant_opportunities").select(
            "title, summary, key_requirements, required_documents, eligibility_criteria, "
            "additional_info_text, description, full_text_content"
        ).eq("id", grant_id).execute()

        if not data.data:
            return "failed"

        grant = data.data[0]

        # Use the full NOFO text for auditing — NOT just the API description
        original_text = (
            grant.get("full_text_content")
            or grant.get("additional_info_text")
            or grant.get("description")
        )

        # Include all extracted fields so the auditor can verify everything
        import json
        generated_extract = json.dumps({
            "summary": grant.get("summary"),
            "key_requirements": grant.get("key_requirements", []),
            "required_documents": grant.get("required_documents", []),
            "eligibility": grant.get("eligibility_criteria"),
        }, indent=2)

        logger.info(f"  🕵️ AI Analysis Pass 2: Auditing '{grant['title'][:30]}...' "
                     f"({len(original_text or ''):,} chars source text)")
        audit_result = verify_analysis(original_text=original_text, generated_extract=generated_extract)

        score = audit_result.get("score", 0)
        reasoning = audit_result.get("reasoning", "")

        # Quality Gate Check
        if score >= 6:  # Lowered from 7 — the citation-based auditor is more rigorous
            logger.info(f"  🟢 Audit Passed (Score: {score}/10)")
            self.sb.table("grant_opportunities").update({
                "verification_score": score,
                "dead_letter_reason": None,
            }).eq("id", grant_id).execute()
            return "ready"
        else:
            logger.warning(f"  🔴 Audit Failed (Score: {score}/10): {reasoning}")
            self._fail_grant(grant_id, f"Audit failed with score {score}: {reasoning}")
            return "failed"

    async def _transition_to_ready(self, row: Dict) -> str:
        """Mark as completely ready; resolve solicitation gate + discovery flags."""
        grant_id = row['id']

        snap = (
            self.sb.table("grant_opportunities")
            .select(
                "solicitation_pdf_url,nofo_file_url,"
                "solicitation_resolution_status,solicitation_exempt_reason",
            )
            .eq("id", grant_id)
            .single()
            .execute()
            .data
            or {}
        )

        promo = solicitation_fields_from_db_urls(
            solicitation_pdf_url=snap.get("solicitation_pdf_url"),
            nofo_file_url=snap.get("nofo_file_url"),
        )

        update_data: Dict = {"processing_state": "ready"}

        if promo:
            update_data.update(promo)
        elif snap.get("solicitation_resolution_status") == "pending_nofo":
            update_data["solicitation_resolution_status"] = "exempt"
            update_data["solicitation_exempt_reason"] = "verified_description_only_audited"

        if "solicitation_exempt_reason" in update_data:
            final_reason = update_data["solicitation_exempt_reason"]
        else:
            final_reason = snap.get("solicitation_exempt_reason")

        nondiscoverable_exempt = frozenset({
            "forecast_only",
            "upstream_rate_limited",
            "upstream_forbidden",
        })
        update_data["is_discoverable"] = (
            final_reason not in nondiscoverable_exempt if final_reason else True
        )

        self.sb.table("grant_opportunities").update(update_data).eq("id", grant_id).execute()
        logger.info(f"  🌟 '{row['title'][:30]}' is now LIVE.")
        return "ready"

    def _update_state(self, grant_id: str, state: str):
        self.sb.table("grant_opportunities").update({"processing_state": state}).eq("id", grant_id).execute()

    def _fail_grant(self, grant_id: str, reason: str):
        self.sb.table("grant_opportunities").update({
            "processing_state": "failed",
            "dead_letter_reason": reason,
        }).eq("id", grant_id).execute()

def main():
    import logging
    logging.getLogger("httpx").setLevel(logging.WARNING)
    logging.getLogger("httpcore").setLevel(logging.WARNING)

    parser = argparse.ArgumentParser(description="Grant Ingestor Orchestrator")
    parser.add_argument("--runs", type=int, default=None, help="Max loops to run")
    args = parser.parse_args()

    orchestrator = Orchestrator()
    asyncio.run(orchestrator.run(max_runs=args.runs))

if __name__ == "__main__":
    main()
