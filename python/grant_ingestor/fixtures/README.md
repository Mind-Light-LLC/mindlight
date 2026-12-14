# Grant ingestor fixtures

**Purpose:** Offline tests for parsers and normalizers (Phase 1+ validation packs) — **no live network**.

## Rules

- **Redact** tokens, emails, internal URLs, or anything identifying real applicants.
- Prefer **minimal** payloads that still exercise branching (forecast vs posted, empty attachments, DOM shape).
- Align with **`GRANT_INGESTION_BUILD_PLAN.md`** Stage validation § golden fixtures.

## Layout

| Folder / pattern | Use                                                                                                                          |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `state/`         | **Phase 3** — one or more snippets per **`grantSources.json`** state key × **mode** (`api`, `html_index`, `curated_agency`). |
| `federal/`       | (future) Simpler / Grants.gov JSON excerpts by shape.                                                                        |

### State snippets (`fixtures/state/`)

- **Naming:** `{registry_key}_{kind}.snippet.html`  
  Examples: `california_state_portal_api_listing.snippet.html`, `nevada_state_portal_html_index_listing.snippet.html`
- **Content:** truncated HTML fragments (listing / hub pages), patterns only — **not** full mirrors of production pages.
- **When you onboard a state:** capture a redacted excerpt after a staging run, drop a file here, and add (`extend`) a row in **`tests/test_state_fixture_files.py`** so CI locks link-extraction behaviour.

Pack 0 remains registry-only (`npm run grant-ingest:validate`). State file fixtures are exercised by **`python -m unittest`** with **`PYTHONPATH=scripts`**.
