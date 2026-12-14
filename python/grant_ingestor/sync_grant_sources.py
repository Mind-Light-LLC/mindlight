"""
Upsert rows in grant_sources from supabase/functions/_shared/grantSources.json.

Registry JSON remains the semantic source of truth in git; DB rows power RLS/UI and
mirror name, urls, adapter, enabled, schedule.

Run: python -m grant_ingestor --sync-registry

Or from code: sync_registry_to_supabase()
"""

from __future__ import annotations

from datetime import datetime, timezone

from .config import get_supabase, get_logger
from .source_registry import load_source_registry

logger = get_logger("sync_registry")


def sync_registry_to_supabase() -> dict:
    definitions = load_source_registry()
    sb = get_supabase()

    synced = 0
    errors = 0

    for d in definitions:
        stamp = datetime.now(timezone.utc).isoformat()
        registry_meta = {
            "registry_probe_status": d.probe_status,
            "registry_synced_at": stamp,
        }
        row = {
            "key": d.key,
            "name": d.name,
            "country": d.country,
            "region": d.region,
            "source_type": d.source_type,
            "adapter": d.adapter,
            "base_url": d.base_url,
            "mode": d.mode,
            "schedule": d.schedule,
            "enabled": d.enabled,
            "seed_urls": d.seed_urls,
            "allowed_domains": d.allowed_domains,
            "ingest_tier": d.ingest_tier,
            "ingest_version": d.ingest_version,
            "dedupe_strategy": d.dedupe_strategy,
            "rfp_discovery_order": d.rfp_discovery_order,
            "priority": d.priority,
            "harvest_max_concurrency": d.harvest_max_concurrency,
            "rate_limit_rps": d.rate_limit_rps,
        }
        try:
            existing = (
                sb.table("grant_sources")
                .select("id,last_run_stats")
                .eq("key", d.key)
                .limit(1)
                .execute()
            )
            merged_stats = {
                **(existing.data[0].get("last_run_stats") or {} if existing.data else {}),
                **registry_meta,
            }
            row["last_run_stats"] = merged_stats
            if existing.data:
                sb.table("grant_sources").update(row).eq("id", existing.data[0]["id"]).execute()
            else:
                sb.table("grant_sources").insert(row).execute()
            synced += 1
        except Exception as e:
            errors += 1
            logger.error("Failed upsert key=%s: %s", d.key, e)

    logger.info("Registry sync complete: %s definitions, %s errors", synced, errors)
    return {"synced": synced, "errors": errors, "total": len(definitions)}
