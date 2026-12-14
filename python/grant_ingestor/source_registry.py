"""
Shared grant source registry loader.

The canonical source definitions live in supabase/functions/_shared/grantSources.json
so both the edge-function control plane and the Python ingestor operate from the same map.
"""

from __future__ import annotations

import json
import os
from dataclasses import dataclass, field
from typing import Optional


PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
REGISTRY_PATH = os.path.join(PROJECT_ROOT, "supabase", "functions", "_shared", "grantSources.json")


@dataclass
class GrantSourceDefinition:
    key: str
    name: str
    country: str
    region: Optional[str]
    source_type: str
    adapter: str
    mode: str
    base_url: str
    seed_urls: list[str]
    allowed_domains: list[str]
    enabled: bool
    schedule: str
    probe_status: str = "unknown"
    ingest_tier: Optional[str] = None
    ingest_version: str = "ingestion_v1"
    dedupe_strategy: Optional[str] = None
    rfp_discovery_order: list[str] = field(default_factory=list)
    priority: int = 100
    harvest_max_concurrency: Optional[int] = None
    rate_limit_rps: Optional[float] = None


def load_source_registry() -> list[GrantSourceDefinition]:
    with open(REGISTRY_PATH, "r", encoding="utf-8") as handle:
        rows = json.load(handle)

    return [
        GrantSourceDefinition(
            key=row["key"],
            name=row["name"],
            country=row["country"],
            region=row.get("region"),
            source_type=row["sourceType"],
            adapter=row["adapter"],
            mode=row["mode"],
            base_url=row["baseUrl"],
            seed_urls=row.get("seedUrls", []),
            allowed_domains=row.get("allowedDomains", []),
            enabled=bool(row.get("enabled", False)),
            schedule=row.get("schedule", "daily"),
            probe_status=row.get("probeStatus", "unknown"),
            ingest_tier=row.get("ingestTier"),
            ingest_version=row.get("ingestVersion") or "ingestion_v1",
            dedupe_strategy=row.get("dedupeStrategy"),
            rfp_discovery_order=list(row.get("rfpDiscoveryOrder") or []),
            priority=int(row.get("priority") or 100),
            harvest_max_concurrency=(
                int(row["harvestMaxConcurrency"])
                if row.get("harvestMaxConcurrency") is not None
                else None
            ),
            rate_limit_rps=(
                float(row["rateLimitRps"])
                if row.get("rateLimitRps") is not None
                else None
            ),
        )
        for row in rows
    ]


def get_source_definition(source_key: str) -> Optional[GrantSourceDefinition]:
    normalized = (source_key or "").strip().lower()
    for definition in load_source_registry():
        if definition.key == normalized:
            return definition
    return None


def get_state_source_definitions(enabled_only: bool = False) -> list[GrantSourceDefinition]:
    definitions = [definition for definition in load_source_registry() if definition.source_type == "state"]
    if enabled_only:
        return [definition for definition in definitions if definition.enabled]
    return definitions


def get_enabled_registry_keys() -> list[str]:
    """Keys with enabled=true in grantSources.json (canonical for production harvest)."""
    return [d.key for d in load_source_registry() if d.enabled]


def resolve_source_keys(source: str) -> list[str]:
    normalized = (source or "all").strip().lower()
    definitions = load_source_registry()
    all_keys = [definition.key for definition in definitions]
    state_keys = [definition.key for definition in definitions if definition.source_type == "state"]

    alias_map = {
        "all": all_keys,
        # Production default: only sources marked enabled in grantSources.json
        "all-enabled": get_enabled_registry_keys(),
        "federal": ["grants_gov"],
        "grants_gov": ["grants_gov"],
        "grants-gov": ["grants_gov"],
        # Retired source. Old flags harvest Grants.gov instead of calling Simpler.
        "simpler_grants_gov": ["grants_gov"],
        "simpler": ["grants_gov"],
        "california": ["california_state_portal"],
        "state": state_keys,
        "ca": ["california_state_portal"],
        # Two-state "virtual finder" slice: CA + NV (harvest NV only after probe passes; `all-enabled` skips disabled keys)
        "ca_nv": ["california_state_portal", "nevada_state_portal"],
        "virtual_ca_nv": ["california_state_portal", "nevada_state_portal"],
        "ny": ["new_york_state_portal"],
        "nv": ["nevada_state_portal"],
        "nevada": ["nevada_state_portal"],
        "tx": ["texas_state_portal"],
        "fl": ["florida_state_portal"],
        "wa": ["washington_state_portal"],
    }

    if normalized in alias_map:
        return alias_map[normalized]
    if normalized in all_keys:
        return [normalized]
    return all_keys
