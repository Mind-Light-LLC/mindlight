"""
Base adapter interface — every grant source adapter implements this.
"""

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import datetime
from typing import Optional

from ..canonical_normalize import grant_row_payload
from ..solicitation_gate import apply_solicitation_gate_to_grant_data, solicitation_fields_from_db_urls
from ..source_registry import get_source_definition


@dataclass
class RawGrant:
    """Raw grant data from any source before normalization."""
    title: str
    funder_name: str
    source: str
    source_id: str
    description: str = ""
    amount_min: Optional[float] = None
    amount_max: Optional[float] = None
    posted_date: Optional[str] = None
    deadline: Optional[str] = None
    focus_areas: list = field(default_factory=list)
    geographic_focus: list = field(default_factory=list)
    application_url: Optional[str] = None
    eligibility_criteria: Optional[str] = None
    startup_friendly: bool = False
    grant_type: str = "federal"
    state: Optional[str] = None
    # Detail fields (populated by fetch_detail)
    additional_info_url: Optional[str] = None
    additional_info_text: Optional[str] = None
    contact_name: Optional[str] = None
    contact_email: Optional[str] = None
    contact_phone: Optional[str] = None
    nofo_url: Optional[str] = None  # Direct link to NOFO PDF/page
    # Raw extra data from the source
    raw_data: dict = field(default_factory=dict)


@dataclass
class EnrichmentResult:
    """Result of enriching a grant from its NOFO."""
    summary: Optional[str] = None
    ai_grant_summary: Optional[str] = None
    category: Optional[str] = None
    key_requirements: list = field(default_factory=list)
    hidden_requirements: list = field(default_factory=list)
    eligibility_criteria: Optional[str] = None
    required_documents: list = field(default_factory=list)
    evaluation_criteria: list = field(default_factory=list)
    reporting_deadlines: list = field(default_factory=list)
    post_award_requirements: list = field(default_factory=list)
    award_notification_date: Optional[str] = None
    project_start_date: Optional[str] = None
    project_end_date: Optional[str] = None
    nofo_raw_text: Optional[str] = None
    nofo_file_url: Optional[str] = None
    solicitation_parsed: Optional[dict] = None
    solicitation_pdf_url: Optional[str] = None
    full_description: Optional[str] = None


class BaseAdapter(ABC):
    """
    Abstract base class for all grant source adapters.

    Each adapter knows how to:
    1. List grants from its source
    2. Fetch detail for a single grant
    3. Find the NOFO/RFP document for a grant
    """

    source_name: str = "unknown"
    source_type: str = "unknown"  # federal, state, foundation, etc.
    source_key: Optional[str] = None

    @abstractmethod
    def fetch_listings(self, limit: int = 100, since: Optional[datetime] = None) -> list[RawGrant]:
        """Fetch grant listings from the source."""
        ...

    @abstractmethod
    def fetch_detail(self, raw_grant: RawGrant) -> RawGrant:
        """Enrich a raw grant with detail data (contact, NOFO links, etc.)."""
        ...

    def get_source_definition(self):
        source_key = self.source_key or self.source_name
        return get_source_definition(source_key) if source_key else None

    def resolve_source_row(self, supabase):
        definition = self.get_source_definition()
        if not definition:
            return None

        result = (
            supabase.table("grant_sources")
            .select("id,key,enabled,last_run_stats")
            .eq("key", definition.key)
            .limit(1)
            .execute()
        )
        rows = result.data or []
        return rows[0] if rows else None

    def upsert_to_db(self, grant: RawGrant) -> str:
        """Upsert a grant into Supabase. Returns 'inserted', 'updated', or 'skipped'."""
        from ..config import get_supabase
        sb = get_supabase()
        source_row = self.resolve_source_row(sb)
        source_id = source_row.get("id") if source_row else None

        stamp = datetime.now().isoformat()
        opp_status = None
        if grant.raw_data:
            opp_status = (
                grant.raw_data.get("opportunity_status")
                or grant.raw_data.get("opp_status")
                or None
            )

        grant_data = grant_row_payload(
            grant,
            source_row_id=source_id,
            stamp=stamp,
        )
        apply_solicitation_gate_to_grant_data(grant_data, grant.raw_data or {})

        existing_query = sb.table("grant_opportunities").select(
            "id,description,upstream_identifiers,solicitation_pdf_url,"
            "nofo_file_url,additional_info_url,solicitation_parsed,"
            "solicitation_resolution_status,solicitation_exempt_reason,"
            "is_discoverable,processing_state"
        )
        if source_id:
            existing_query = existing_query.eq("grant_source_id", source_id)
        existing = existing_query.eq("source_id", grant.source_id).execute()

        if existing.data:
            existing_row = existing.data[0]
            merged_for_gate = dict(grant_data)
            merged_for_gate["solicitation_pdf_url"] = (
                grant_data.get("solicitation_pdf_url") or existing_row.get("solicitation_pdf_url")
            )
            merged_for_gate["nofo_file_url"] = (
                grant_data.get("nofo_file_url") or existing_row.get("nofo_file_url")
            )
            merged_for_gate["additional_info_url"] = (
                grant_data.get("additional_info_url") or existing_row.get("additional_info_url")
            )
            raw_for_gate = grant.raw_data or {}
            if not isinstance(raw_for_gate, dict):
                raw_for_gate = {}
            merged_parse = merged_for_gate.get("solicitation_parsed") or existing_row.get(
                "solicitation_parsed"
            )
            merged_parse_dict = merged_parse if isinstance(merged_parse, dict) else {}
            apply_solicitation_gate_to_grant_data(
                merged_for_gate,
                {**merged_parse_dict, **raw_for_gate},
            )

            gate_slice = {
                "solicitation_resolution_status": merged_for_gate["solicitation_resolution_status"],
                "solicitation_exempt_reason": merged_for_gate.get("solicitation_exempt_reason"),
                "is_discoverable": merged_for_gate["is_discoverable"],
            }

            if existing_row.get("processing_state") == "ready":
                promo = solicitation_fields_from_db_urls(
                    solicitation_pdf_url=merged_for_gate.get("solicitation_pdf_url"),
                    nofo_file_url=merged_for_gate.get("nofo_file_url"),
                )
                gate_slice.update(promo)
                if not promo:
                    gate_slice["solicitation_resolution_status"] = existing_row.get(
                        "solicitation_resolution_status",
                        merged_for_gate["solicitation_resolution_status"],
                    )
                    gate_slice["solicitation_exempt_reason"] = existing_row.get(
                        "solicitation_exempt_reason"
                    )
                gate_slice["is_discoverable"] = existing_row.get("is_discoverable")

            existing_desc = existing_row.get("description", "") or ""
            prior_ids = existing_row.get("upstream_identifiers") or {}
            merged_upstream = {**prior_ids, **grant_data.get("upstream_identifiers", {})}
            grant_data["upstream_identifiers"] = merged_upstream
            # Never overwrite processing_state on existing grants
            # (it would reset 'ready' grants back to 'discovered')
            update_data = {k: v for k, v in grant_data.items()}
            update_data.update(gate_slice)
            # Only update if we have better data
            if len(update_data["description"]) > len(existing_desc) or not existing_desc.strip():
                update_data["last_seen_at"] = stamp
                if opp_status:
                    update_data["source_opportunity_status"] = str(opp_status)[:160]
                sb.table("grant_opportunities").update(update_data).eq(
                    "id", existing_row["id"]
                ).execute()
                return "updated"
            else:
                # Still update metadata even if description isn't better
                metadata_only = {
                    k: v for k, v in update_data.items()
                    if k not in ("description", "title", "funder_name")
                    and v is not None
                }
                metadata_only["last_seen_at"] = stamp
                if opp_status:
                    metadata_only["source_opportunity_status"] = str(opp_status)[:160]
                if metadata_only:
                    sb.table("grant_opportunities").update(metadata_only).eq(
                        "id", existing_row["id"]
                    ).execute()
                return "skipped"
        else:
            # Only new grants start as 'discovered'; discoverability gated by solicitation (Phase 1)
            grant_data["processing_state"] = "discovered"
            grant_data["first_seen_at"] = stamp
            sb.table("grant_opportunities").insert(grant_data).execute()
            return "inserted"
