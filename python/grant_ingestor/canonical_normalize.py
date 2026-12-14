"""
ingestion_v1: single place that maps RawGrant → grant_opportunities upsert fields.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any, Optional


def build_upstream_identifiers(grant: Any) -> dict[str, Any]:
    """Cross-mirror identifiers for dedupe tracing (merge-friendly)."""
    raw = grant.raw_data or {}
    legacy = raw.get("legacy_opportunity_id")
    if legacy is None and grant.source in ("grants_gov", "simpler_grants", "simpler_grants_gov"):
        legacy = grant.source_id

    out: dict[str, Any] = {}
    if legacy:
        out["legacy_opportunity_id"] = str(legacy)
    oid = raw.get("opportunity_id")
    if oid:
        out["opportunity_id"] = str(oid)
    onum = raw.get("opportunity_number")
    if onum:
        out["opportunity_number"] = str(onum)
    if grant.source:
        out["ingest_source"] = grant.source
    if grant.source_id:
        out["ingest_source_id"] = str(grant.source_id)
    portal_detail = raw.get("portal_detail_url")
    if portal_detail:
        out["portal_detail_url"] = str(portal_detail)
    portal_mode_meta = raw.get("portal_mode")
    if portal_mode_meta:
        out["portal_mode"] = str(portal_mode_meta)
    up_acc = raw.get("upstream_access")
    if isinstance(up_acc, dict) and len(up_acc) > 0:
        out["upstream_access"] = up_acc
    return out


def grant_row_payload(
    grant: Any,
    *,
    source_row_id: Optional[str],
    stamp: str,
) -> dict[str, Any]:
    """Columns for insert or full replace update (caller strips processing_state rules)."""
    opp_status = None
    if grant.raw_data:
        opp_status = (
            grant.raw_data.get("opportunity_status")
            or grant.raw_data.get("opp_status")
            or None
        )

    grant_data: dict[str, Any] = {
        "title": grant.title,
        "funder_name": grant.funder_name,
        "description": (grant.description or "")[:5000],
        "source": grant.source,
        "source_id": grant.source_id,
        "grant_source_id": source_row_id,
        "grant_type": grant.grant_type,
        "state": grant.state,
        "amount_min": grant.amount_min,
        "amount_max": grant.amount_max,
        "posted_date": grant.posted_date or datetime.now().isoformat(),
        "deadline": grant.deadline,
        "focus_areas": grant.focus_areas or ["General"],
        "geographic_focus": grant.geographic_focus or ["National"],
        "application_url": grant.application_url,
        "eligibility_criteria": grant.eligibility_criteria,
        "startup_friendly": grant.startup_friendly,
        "additional_info_url": grant.additional_info_url,
        "additional_info_text": grant.additional_info_text,
        "last_updated": stamp,
        "solicitation_parsed": grant.raw_data,
        "last_seen_at": stamp,
        "upstream_identifiers": build_upstream_identifiers(grant),
    }

    if grant.nofo_url:
        grant_data["solicitation_pdf_url"] = grant.nofo_url

    if opp_status:
        grant_data["source_opportunity_status"] = str(opp_status)[:160]

    if grant.raw_data:
        if grant.raw_data.get("cfda_number"):
            grant_data["cfda_number"] = grant.raw_data["cfda_number"]
        if grant.raw_data.get("expected_awards"):
            grant_data["expected_awards"] = grant.raw_data["expected_awards"]
        if grant.raw_data.get("is_forecast"):
            grant_data["is_forecast"] = True

    if grant.contact_name or grant.contact_email:
        grant_data["grantor_contact"] = {
            "name": grant.contact_name or "",
            "email": grant.contact_email or "",
            "phone": grant.contact_phone or "",
        }

    return grant_data
