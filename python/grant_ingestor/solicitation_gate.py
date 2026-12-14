"""
Phase 1 — Derive solicitation_resolution_status + discoverability hints from harvest payload.

Phil / match_grant_opportunities should not surface rows stuck in pending_nofo.
"""

from __future__ import annotations

from typing import Any, Mapping, MutableMapping


def _str_lower(v: Any) -> str:
    return (str(v).strip().lower()) if v is not None else ""


def _has_pdfish_url(url: str | None) -> bool:
    if not url or not isinstance(url, str):
        return False
    u = url.strip().lower()
    if not u.startswith(("http://", "https://")):
        return False
    return u.endswith(".pdf") or "/pdf" in u or "mime=pdf" in u


def solicitation_fields_after_upsert(
    *,
    solicitation_pdf_url: str | None,
    nofo_file_url: str | None,
    additional_info_url: str | None,
    raw_data: Mapping[str, Any] | None,
) -> dict[str, Any]:
    """
    Returns columns to merge into grant_opportunities upsert:
    solicitation_resolution_status, solicitation_exempt_reason, is_discoverable
    """
    raw = dict(raw_data or {})

    if raw.get("is_forecast") is True:
        return {
            "solicitation_resolution_status": "exempt",
            "solicitation_exempt_reason": "forecast_only",
            "is_discoverable": False,
        }

    status_any = raw.get("opportunity_status") or raw.get("opp_status")
    sl = _str_lower(status_any)
    if sl in ("forecast", "forecasted"):
        return {
            "solicitation_resolution_status": "exempt",
            "solicitation_exempt_reason": "forecast_only",
            "is_discoverable": False,
        }

    if _has_pdfish_url(solicitation_pdf_url) or _has_pdfish_url(nofo_file_url):
        return {
            "solicitation_resolution_status": "rfp_pdf",
            "solicitation_exempt_reason": None,
            "is_discoverable": True,
        }

    add = (additional_info_url or "").strip()
    if (
        add.startswith("http")
        and "mailto:" not in add.lower()
        and len(add) >= 12
        and ".pdf" in add.lower()
    ):
        return {
            "solicitation_resolution_status": "rfp_pdf",
            "solicitation_exempt_reason": None,
            "is_discoverable": True,
        }

    acc = raw.get("upstream_access")
    if isinstance(acc, dict):
        kind = acc.get("kind")
        if kind == "rate_limited":
            return {
                "solicitation_resolution_status": "exempt",
                "solicitation_exempt_reason": "upstream_rate_limited",
                "is_discoverable": False,
            }
        if kind == "forbidden":
            return {
                "solicitation_resolution_status": "exempt",
                "solicitation_exempt_reason": "upstream_forbidden",
                "is_discoverable": False,
            }
        if kind == "login_wall":
            return {
                "solicitation_resolution_status": "exempt",
                "solicitation_exempt_reason": "authenticated_upstream_detail",
                "is_discoverable": True,
            }

    return {
        "solicitation_resolution_status": "pending_nofo",
        "solicitation_exempt_reason": None,
        "is_discoverable": True,
    }


def apply_solicitation_gate_to_grant_data(
    grant_data: MutableMapping[str, Any],
    raw_data: Mapping[str, Any] | None,
) -> None:
    """Merge gate fields in-place (mutates grant_data)."""
    gate = solicitation_fields_after_upsert(
        solicitation_pdf_url=grant_data.get("solicitation_pdf_url"),
        nofo_file_url=grant_data.get("nofo_file_url"),
        additional_info_url=grant_data.get("additional_info_url"),
        raw_data=raw_data,
    )
    grant_data.update(gate)


def solicitation_fields_from_db_urls(
    *,
    solicitation_pdf_url: str | None,
    nofo_file_url: str | None,
) -> dict[str, Any]:
    """After orchestrator persists PDF paths, promote resolution when applicable."""
    url = solicitation_pdf_url or nofo_file_url
    if _has_pdfish_url(url):
        return {
            "solicitation_resolution_status": "rfp_pdf",
            "solicitation_exempt_reason": None,
        }
    return {}
