"""
Mode-aware listing URL extraction for US state portals (Phase 3).

Keeps Gemini scout as enrichment; deterministic candidates improve html_index /
curated_agency portals that do not match CA-specific URL patterns.
"""

from __future__ import annotations

import re
from typing import Callable
from urllib.parse import urlparse, urljoin

from ..config import get_logger

logger = get_logger("state_portal.discovery")

# Minimum path/url signal that a leaf page is grant-like (not nav / policy pages).
_PATH_SEGMENT_HINT = re.compile(
    r"(grant|funding|solicitation|solici|rfo|rfp|rfq|opportunit|\bopp\b|award|notice|announce|"
    r"bidding|proposal|ccf|capital|recovery|program|applications?)",
    re.IGNORECASE,
)


def _host_allowed(hostname: str, allowed_lower: frozenset[str]) -> bool:
    h = hostname.lower().rstrip(".")
    return h in allowed_lower or any(
        h == d or h.endswith("." + d) for d in allowed_lower
    )


def _canonicalize_url_candidates(
    urls: list[str],
    *,
    portal_url: str,
    allowed_domains: list[str],
) -> list[str]:
    allowed_lower = frozenset(d.strip().lower().lstrip(".").strip() for d in allowed_domains if d)
    try:
        portal_host = urlparse(portal_url).netloc.lower()
        portal_path = urlparse(portal_url).path.rstrip("/")
    except Exception:
        portal_host = ""
        portal_path = ""

    out: list[str] = []
    seen: set[str] = set()
    for raw in urls:
        u = (raw or "").strip()
        if not u.startswith(("http://", "https://")):
            continue
        try:
            parsed = urlparse(u)
            if parsed.scheme not in ("http", "https"):
                continue
            if not _host_allowed(parsed.netloc, allowed_lower):
                continue
            normalized = parsed._replace(fragment="").geturl()
            path = (parsed.path or "").rstrip("/")
            if portal_path and path == portal_path:
                continue
            if normalized in seen:
                continue
            seen.add(normalized)
            out.append(normalized)
        except Exception:
            continue

    if portal_host and allowed_lower and not out:
        logger.debug("No in-domain links passed filter; allowed=%s", allowed_domains)
    return out


def _extract_hrefs_bs4(html: str, base_url: str) -> list[str]:
    try:
        from bs4 import BeautifulSoup
    except ImportError:
        return []

    soup = BeautifulSoup(html, "html.parser")
    hrefs: list[str] = []
    for a in soup.find_all("a", href=True):
        href = (a.get("href") or "").strip()
        if not href or href.startswith(("#", "javascript:", "mailto:")):
            continue
        full = urljoin(base_url, href)
        hrefs.append(full)
    return hrefs


def _extract_hrefs_regex(html: str, base_url: str) -> list[str]:
    found = re.findall(r'href=["\']([^"\']+)["\']', html, flags=re.IGNORECASE)
    out: list[str] = []
    for h in found:
        h = h.strip()
        if not h or h.startswith(("#", "javascript:", "mailto:")):
            continue
        out.append(urljoin(base_url, h))
    return out


def _ca_grants_portal_regex_urls(html: str, portal_url: str) -> list[str]:
    """Legacy California portal pattern: /grants/slug/."""
    ca_pattern = re.findall(
        r'href=["\']([^"\']*/grants/[a-z0-9][a-z0-9-]+[a-z0-9]/?)["\']',
        html,
        re.I,
    )
    urls: list[str] = []
    for url in ca_pattern:
        full = urljoin(portal_url, url) if not url.startswith("http") else url
        if full.rstrip("/") != portal_url.rstrip("/"):
            urls.append(full)
    return urls


def _filter_grant_like_paths(urls: list[str], strict: bool) -> list[str]:
    filtered: list[str] = []
    for u in urls:
        try:
            path = urlparse(u).path or ""
        except Exception:
            continue
        if strict:
            if _PATH_SEGMENT_HINT.search(path) or _PATH_SEGMENT_HINT.search(u):
                filtered.append(u)
        else:
            filtered.append(u)
    return filtered


def collect_listing_url_candidates(
    html: str,
    *,
    portal_url: str,
    allowed_domains: list[str],
    mode: str,
    link_filter: Callable[[list[str]], list[str]] | None = None,
) -> list[str]:
    """
    Returns ordered unique candidate detail URLs before Gemini merge.

    mode: api | html_index | curated_agency (from grantSources.json)
    """
    mode_l = (mode or "html_index").strip().lower()
    base = portal_url

    ca_regex: list[str] = []
    if mode_l == "api":
        ca_regex = _ca_grants_portal_regex_urls(html, portal_url)

    hrefs = _extract_hrefs_bs4(html, base)
    if not hrefs:
        hrefs = _extract_hrefs_regex(html, base)

    strict_leaf = mode_l in ("html_index", "curated_agency")

    hrefs_strict = _filter_grant_like_paths(hrefs, strict=strict_leaf)
    merged = ca_regex + hrefs_strict
    if not merged and strict_leaf:
        merged = ca_regex + _filter_grant_like_paths(hrefs, strict=False)

    canonical = _canonicalize_url_candidates(
        merged,
        portal_url=portal_url,
        allowed_domains=allowed_domains,
    )
    if link_filter:
        canonical = link_filter(canonical)
    deduped = list(dict.fromkeys(canonical))
    return deduped[:200]
