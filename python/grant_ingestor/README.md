# Grant ingestor (Python)

Operational entrypoint for **harvest**, **probe**, **enrich**, and **registry sync**. Canonical registry: `supabase/functions/_shared/grantSources.json`.

## Quick start

From **repo root** (the directory that contains `scripts/` and `.venv/`), with `.venv` and env vars configured for Supabase (see project docs). The package path is under `scripts/`, so **`PYTHONPATH=scripts`** is required:

```bash
PYTHONPATH=scripts ./.venv/bin/python -m grant_ingestor --probe all-enabled
PYTHONPATH=scripts ./.venv/bin/python -m grant_ingestor --harvest federal --limit 50
PYTHONPATH=scripts ./.venv/bin/python -m grant_ingestor --sync-registry
```

If you **`cd scripts`**, the interpreter must still be the **repo** venv (`../` = parent of `scripts/` only when your cwd is `scripts/`, not `scripts/grant_ingestor/`):

```bash
cd "$(git rev-parse --show-toplevel)/scripts"
../.venv/bin/python -m grant_ingestor --probe all-enabled   # PYTHONPATH=cwd ⇒ scripts on path
```

Do **not** use `../.venv` from inside `scripts/grant_ingestor/` — use repo root + `PYTHONPATH=scripts` instead.

## Phase 0 validation (no secrets)

Structural checks on the JSON registry — same **pack 0** as [`scripts/agents/evals/grant-ingestion/README.md`](../agents/evals/grant-ingestion/README.md):

```bash
npm run grant-ingest:validate
```

## Fixtures (Phase 1+)

Upstream samples for adapter tests (`api` / `html_index`) live under **`fixtures/`** — redact credentials and scrub PII before commit. See [`fixtures/README.md`](fixtures/README.md).

## Plan

Staging gates and later packs are in [`docs/engineering/GRANT_INGESTION_BUILD_PLAN.md`](../../docs/engineering/GRANT_INGESTION_BUILD_PLAN.md).
