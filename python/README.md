# Mind Light Python Pipelines (`grant_ingestor` & Nonprofit Utilities)

Python ingestion adapters, NOFO / PDF parsers, and EIN normalization utilities used to index public federal, state, and local grant opportunities into Mind Light.

## What Lives Here

- **`grant_ingestor/`**: Federal (`adapters/federal.py`), state (`adapters/state.py`), and portal discovery (`adapters/state_portal_discovery.py`) crawlers, PDF / NOFO extractors (`extractors/nofo_crawler.py`, `extractors/pdf_parser.py`), solicitation eligibility checks (`solicitation_gate.py`), and unit tests (`tests/`).
- **`tools/`**: Deterministic EIN validation (`ein_format.py`), IRS Form 990 operating-scale classification (`nonprofit_operating_scale.py`), and solicitation parsing (`solicitation_parser.py`).

## Run Tests Locally

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r python/requirements.txt
PYTHONPATH=python:python/tools pytest python/grant_ingestor/tests python/tools
```

## Probe or Harvest Public Grant Portals

```bash
PYTHONPATH=python:python/tools python -m grant_ingestor --probe all-enabled
PYTHONPATH=python:python/tools python -m grant_ingestor --harvest federal --limit 25
```

## Contributing a New State or City Grant Portal Adapter

Civic-tech contributors are welcome to add new state, county, or municipal grant portal adapters:

1. Add or update the source entry in `supabase/functions/_shared/grantSources.json`.
2. Add a sanitized HTML or JSON fixture under `python/grant_ingestor/fixtures/state/` (no credentials or personal data).
3. Implement or extend the adapter in `python/grant_ingestor/adapters/` and add a matching test in `python/grant_ingestor/tests/`.
