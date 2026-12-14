"""
Detect when upstream grant pages are inaccessible to anonymous ingestion (login, 403, rate limits).

Signals are stored on RawGrant.raw_data['upstream_access'] and copied into upstream_identifiers
for Phil / operator visibility. Not legal advice; "paywall" usually means account/login wall.
"""

from __future__ import annotations

import re
from typing import Any
from urllib.parse import urlparse


def _lw(s: str | None) -> str:
    return (s or "").lower()


def classify_upstream_access(
    *,
    response_status: int | None,
    initial_url: str,
    final_url: str | None,
    html: str | None,
) -> dict[str, Any]:
    """
    Best-effort classifier for unattended browser fetching.

    Returns a dict with 'kind' in {rate_limited, forbidden, login_wall} or {'kind': None}
    when no strong signal (open/HTML marketing pages without NOFO ≠ login wall).
    """
    fu = final_url or initial_url or ""
    status = int(response_status) if response_status is not None else None
    snippet = _lw(html[:12000]) if html else ""

    if status == 429:
        return {"kind": "rate_limited", "confidence": "high", "http_status": status, "final_url": fu}
    if status == 403:
        return {"kind": "forbidden", "confidence": "high", "http_status": status, "final_url": fu}
    if status == 401:
        return {"kind": "login_wall", "confidence": "high", "http_status": status, "final_url": fu}

    parsed = urlparse(_lw(fu))
    host_path = f"{parsed.netloc}{parsed.path}"

    login_path_signals = (
        "/login",
        "/signin",
        "/sign-in",
        "/log-in",
        "/authenticat",
        "/oauth/",
        "/openid",
        "/saml/",
        "/sso/",
        "microsoftonline.",
        "/adfs/",
        ".okta.com",
        "/authorize?",
    )
    if any(sig in host_path for sig in login_path_signals):
        return {"kind": "login_wall", "confidence": "medium", "http_status": status, "final_url": fu}

    # HTML heuristics (login forms / SSO copy) — noisy; keep conservative.
    if snippet:
        pwd_markers = (
            'type="password"',
            "type='password'",
            'id="password"',
            ">password<",
            "sign in to continue",
            "log in to continue",
            "sign in required",
            "you must log in",
        )
        hits = sum(1 for m in pwd_markers if m in snippet)
        if hits >= 2 or ('type="password"' in snippet and "sign in" in snippet):
            return {"kind": "login_wall", "confidence": "low", "http_status": status, "final_url": fu}

        if re.search(r"\bcaptcha\b", snippet) and "password" in snippet:
            return {"kind": "login_wall", "confidence": "low", "http_status": status, "final_url": fu}

    return {"kind": None, "confidence": "none", "http_status": status, "final_url": fu}


def summarize_upstream_access_signals(signals: list[dict[str, Any]]) -> dict[str, Any]:
    """Aggregate multiple page fetches for probe / ledger display."""
    kinds = [str(s.get("kind")) for s in signals if s.get("kind")]
    if not kinds:
        return {"dominant": None, "observed": []}
    priority = ("rate_limited", "forbidden", "login_wall")
    for p in priority:
        if p in kinds:
            return {"dominant": p, "observed": kinds}
    return {"dominant": kinds[0], "observed": kinds}
