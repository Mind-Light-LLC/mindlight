-- Make CSV donor imports idempotent.
--
-- finance-orchestrator upserts donations with
--   onConflict: 'nonprofit_id,connector_id,external_id'
-- and the only index backing that target is PARTIAL:
--
--   idx_donations_connector_external_unique
--     on donations (nonprofit_id, connector_id, external_id)
--     where connector_id is not null and external_id is not null
--
-- A CSV import has no connector, so connector_id is null, so every imported row
-- falls outside that index and the conflict target can never match. Re-importing
-- a file inserts the whole file again. Verified on prod 2026-08-20: all 207
-- manual donations carry connector_id null, and 207 of them carry external_id
-- null as well.
--
-- This adds the sibling index for the connector-less half of the same key
-- space, keyed on integration_source (which the orchestrator sets from the
-- provider) in place of the connector. The two indexes are disjoint by their
-- where clauses, so neither can shadow the other.
--
-- Additive and non-destructive. The predicate excludes external_id is null, so
-- every donation currently on prod is outside this index and it builds without
-- touching existing rows. It cannot fail on duplicates that already exist,
-- because no existing row qualifies.

create unique index if not exists idx_donations_source_external_unique
  on public.donations (nonprofit_id, integration_source, external_id)
  where connector_id is null
    and external_id is not null
    and integration_source is not null;

comment on index public.idx_donations_source_external_unique is
  'Dedup key for imports that have no connector (CSV, manual upload). Sibling of idx_donations_connector_external_unique, which only covers connector-backed syncs. Disjoint predicates: this one requires connector_id is null, that one requires it is not null.';
