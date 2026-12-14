"""
CLI entry point — run with: python -m grant_ingestor [options]
(from repo: cd scripts && python -m grant_ingestor ...)

Examples:
    python -m grant_ingestor --status
    python -m grant_ingestor --probe all-enabled
    python -m grant_ingestor --harvest all-enabled --limit 200
    python -m grant_ingestor --harvest federal --limit 100
    python -m grant_ingestor --sync-registry
"""

import argparse
import logging
import sys

from .pipeline import harvest, enrich, probe_sources, status
from .config import get_logger
from .sync_grant_sources import sync_registry_to_supabase
logger = get_logger("main")


def main():
    parser = argparse.ArgumentParser(
        prog="grant_ingestor",
        description="Mind Light Universal Grant Ingestor — Centralized pipeline for all grant sources",
    )

    group = parser.add_mutually_exclusive_group(required=False)
    group.add_argument(
        "--harvest",
        metavar="SOURCE",
        help="Harvest (federal, california, all, all-enabled, grant source key from grantSources.json)",
    )
    group.add_argument(
        "--probe",
        metavar="SOURCE",
        help="Probe sources (federal, all, all-enabled, or a registry key)",
    )
    group.add_argument(
        "--enrich",
        action="store_true",
        help="Enrich existing grants that lack summaries/requirements",
    )
    group.add_argument(
        "--status",
        action="store_true",
        help="Show current grant database statistics",
    )
    group.add_argument(
        "--sync-registry",
        action="store_true",
        help="Upsert grant_sources rows from supabase/functions/_shared/grantSources.json",
    )

    parser.add_argument("--limit", type=int, default=50, help="Max grants to process (default: 50)")
    parser.add_argument("--deep", action="store_true", help="Deep mode: parse NOFO PDFs for enrichment")
    parser.add_argument("--force", action="store_true", help="Force re-enrich grants that already have summaries")
    parser.add_argument("--source", type=str, help="Filter enrichment by source (e.g., grants_gov)")
    parser.add_argument("--verbose", "-v", action="store_true", help="Show debug output")
    parser.add_argument(
        "--discovery-run-id",
        type=str,
        default=None,
        help="Correlation id for Phil discovery runs — logs/METADATA + grant_sources stats (env: GRANT_INGEST_DISCOVERY_RUN_ID)",
    )

    args = parser.parse_args()

    if not any(
        [
            args.status,
            args.harvest,
            args.probe,
            args.enrich,
            args.sync_registry,
        ]
    ):
        parser.error(
            "Specify one mode: --status, --harvest, --probe, --enrich, or --sync-registry"
        )

    if args.verbose:
        logging.basicConfig(level=logging.DEBUG, format="%(asctime)s | %(levelname)s | %(message)s")
    else:
        logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)s | %(message)s")

    if args.sync_registry:
        out = sync_registry_to_supabase()
        print(f"\nRegistry sync: {out['synced']} upserted, {out['errors']} errors (total keys {out['total']})")
        sys.exit(0 if out["errors"] == 0 else 1)

    if args.status:
        stats = status()
        print("\n" + "=" * 50)
        print("GRANT DATABASE STATUS")
        print("=" * 50)
        print(f"  Total grants:        {stats['total_grants']}")
        print(f"  With summary:        {stats['with_summary']}")
        print(f"  With requirements:   {stats['with_requirements']}")
        print(f"  Pending enrichment:  {stats['pending_enrichment']}")
        print(f"  % Enriched:          {stats['pct_enriched']}%")
        print("=" * 50)

    elif args.harvest:
        stats = harvest(
            source=args.harvest,
            limit=args.limit,
            deep=args.deep,
            discovery_run_id=args.discovery_run_id,
        )
        print("\nHARVEST RESULTS:")
        for src, s in stats.items():
            print(f"  {src}: +{s['inserted']} new, ~{s['updated']} updated, {s['errors']} errors")

    elif args.probe:
        results = probe_sources(source=args.probe, sample_size=min(args.limit, 10))
        print("\nSOURCE PROBE RESULTS:")
        for source_key, result in results.items():
            print(
                f"  {source_key}: {result['probe_status']} "
                f"(normalized={result.get('normalized_count')}, "
                f"listed={result.get('listing_count')}, "
                f"error={result.get('error_summary')})"
            )

    elif args.enrich:
        stats = enrich(limit=args.limit, source=args.source, deep=args.deep, force=args.force)
        print(
            f"\nENRICHMENT: {stats['enriched']}/{stats['processed']} grants enriched "
            f"({stats['summaries_added']} summaries, {stats['requirements_added']} requirements)"
        )


if __name__ == "__main__":
    main()
