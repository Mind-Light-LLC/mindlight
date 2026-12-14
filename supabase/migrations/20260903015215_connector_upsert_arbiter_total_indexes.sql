-- 20260903015215_connector_upsert_arbiter_total_indexes.sql
--
-- Allocated by: npm run migrations:new -- connector_upsert_arbiter_total_indexes
--
-- Give four more connector upserts an arbiter they can actually infer.
--
-- This is the cell Finding 3 of
-- .claude/plans/2026-09-03-t209-followup-donations-arbiter/schema-attestation.md
-- deferred. Same defect as 20260903011410_donations_connector_arbiter_total_index
-- and 20260802200000_grade_index_not_partial, on four more tables.
--
-- The defect. A PostgREST upsert names its ON CONFLICT arbiter through the
-- `on_conflict=` query parameter, which is a bare column list. Postgres infers a
-- PARTIAL unique index only when the statement repeats the index predicate in a
-- WHERE clause, and there is no way to put one there. So a conflict target
-- backed only by a partial index matches nothing, and the statement is rejected
-- whole: SQLSTATE 42P10, HTTP 400, zero rows written. Not a partial write and
-- not a silent duplicate. The entire batch is dropped.
--
-- Reproduced before it was fixed, per .claude/rules/schema-truth.md, on
-- PostgreSQL 17.6 (prod's exact patch level, `select version()`) behind
-- PostgREST 14.1, over replicas of these four tables built from the column list
-- in information_schema.columns and the index definitions in pg_indexes, both
-- read verbatim off prod zdcbqrqriawuutsbambd on 2026-09-02. Each call site was
-- driven through the supabase-js version it actually imports, with the real
-- payload projection. All four returned:
--
--   POST /<table>?on_conflict=<bare column list>  ->  400
--   {"code":"42P10","message":"there is no unique or exclusion constraint
--    matching the ON CONFLICT specification"}
--   rows 0 -> 0
--
-- Why one migration for four tables, when the donations cell deliberately did
-- not sweep them in. That header's objection was to mixing these into a fix
-- whose own argument was still being made, and to a file touching five tables
-- with five different arguments. These four share ONE argument, stated once and
-- checked once per table below: every predicate is `<column> IS NOT NULL` on a
-- column that is itself in the index. That is the only shape where a total
-- index is equivalence-preserving, because a unique index is NULLS DISTINCT and
-- therefore already ignores rows with a null in the key. Each block below names
-- its predicate so the check is visible per table rather than asserted once.
--
-- The contrast is the donations half that stayed escalated:
-- idx_donations_source_external_unique is predicated on `connector_id IS NULL`,
-- a column OUTSIDE its index, so a total index there would newly collapse a
-- connector-synced gift and a CSV row sharing an external id. That changes what
-- collides, on a finance table, so it is Dishant's call and is untouched here.
-- No index in this file has that shape.
--
-- Cannot fail on existing data. Probed by object on prod 2026-09-02: all four
-- tables hold ZERO rows, so every index builds over an empty heap. The counts
-- were taken two ways, because a naive GROUP BY treats NULLs as equal and
-- over-reports duplicates the way a unique index would not: grouping on the key
-- columns, and grouping only over rows whose every key column is non-null,
-- which is what a NULLS DISTINCT unique index actually compares. Both read 0
-- for all four tables. The equivalence was additionally rehearsed on the 17.6
-- replica: null-keyed rows insert freely under the new indexes, and a duplicate
-- of a fully non-null key is rejected exactly as the partial index rejects it.
--
-- Additive and non-destructive. Four `create unique index if not exists`. No
-- table, column, constraint, policy, grant, or function is created, altered or
-- dropped, so `npm run types:supabase` has nothing to regenerate (an index is
-- not part of the generated type surface) and no handler depends on these
-- existing in order to run.
--
-- The partial indexes are deliberately LEFT IN PLACE, exactly as the donations
-- migration left its sibling. They become redundant, since each pair enforces
-- the same rule, but dropping an index on a live finance table is the
-- destructive class that waits for a person, and nothing breaks while both
-- exist: ON CONFLICT simply infers the one it can. Retiring the four partial
-- indexes is a separate, human-gated cleanup.

-- 1. recurring_giving_series
--    Site: supabase/functions/finance-orchestrator/index.ts:472
--    Sends: on_conflict = 'nonprofit_id,connector_id,external_id'
--    Only backing index today:
--      idx_recurring_giving_series_external_unique
--        ON (nonprofit_id, connector_id, external_id) WHERE external_id IS NOT NULL
--    Predicate names external_id, which IS in the index, and says nothing else.
--    Equivalence-preserving: NULLS DISTINCT already exempts null-external_id
--    rows, and connector_id being nullable is likewise already handled, so the
--    total index forbids exactly what the partial one forbids.
create unique index if not exists recurring_giving_series_external_arbiter_key
  on public.recurring_giving_series (nonprofit_id, connector_id, external_id);

comment on index public.recurring_giving_series_external_arbiter_key is
  'Conflict arbiter for the recurring-series connector upsert (finance-orchestrator). NOT partial: PostgREST sends a bare column list, so ON CONFLICT can never infer a predicated index, and the sibling idx_recurring_giving_series_external_unique is partial on external_id IS NOT NULL. Enforces the same rule by NULL distinctness.';

-- 2. fundraising_dimensions
--    Site: supabase/functions/finance-orchestrator/index.ts:425
--    Sends: on_conflict = 'nonprofit_id,connector_id,dimension_type,external_id'
--    Only backing index today:
--      idx_fundraising_dimensions_external_unique
--        ON (nonprofit_id, connector_id, dimension_type, external_id)
--        WHERE external_id IS NOT NULL
--    Same shape, same argument. Note the handler defaults external_id to
--    `${dimension_type}:${name}` when the provider sends none, so in practice
--    the column is rarely null; that makes the index MORE constraining in
--    practice, not less, and changes nothing about the equivalence.
create unique index if not exists fundraising_dimensions_external_arbiter_key
  on public.fundraising_dimensions (nonprofit_id, connector_id, dimension_type, external_id);

comment on index public.fundraising_dimensions_external_arbiter_key is
  'Conflict arbiter for the fundraising-dimension connector upsert (finance-orchestrator). NOT partial: PostgREST sends a bare column list, so ON CONFLICT can never infer a predicated index, and the sibling idx_fundraising_dimensions_external_unique is partial on external_id IS NOT NULL. Enforces the same rule by NULL distinctness.';

-- 3. pledges
--    Site: supabase/functions/_shared/finance/pledgeSync.ts:99
--    Sends: on_conflict = 'nonprofit_id, source, external_id'
--    Only backing index today:
--      uniq_pledges_source_external
--        ON (nonprofit_id, source, external_id) WHERE external_id IS NOT NULL
--    Same shape, same argument. `source` is NOT NULL with default 'manual', so
--    external_id is the only nullable member of the key and the predicate names
--    exactly it.
create unique index if not exists pledges_source_external_arbiter_key
  on public.pledges (nonprofit_id, source, external_id);

comment on index public.pledges_source_external_arbiter_key is
  'Conflict arbiter for the pledge sync upsert (_shared/finance/pledgeSync.ts). NOT partial: PostgREST sends a bare column list, so ON CONFLICT can never infer a predicated index, and the sibling uniq_pledges_source_external is partial on external_id IS NOT NULL. Enforces the same rule by NULL distinctness.';

-- 4. nonprofit_knowledge_base
--    Sites: supabase/functions/grant-kb-capture/index.ts:124, :208, :232
--    Sends: on_conflict = 'source_ref,source_type'
--    Only backing index today:
--      nonprofit_knowledge_base_source_ref_type_uidx
--        ON (source_ref, source_type) WHERE source_ref IS NOT NULL
--    Predicate names source_ref, which IS in the index. Both columns are
--    nullable and NULLS DISTINCT covers both, so the total index is equivalent.
--    Deliberately NOT widened to include nonprofit_id: the key is org-agnostic
--    today, source_ref is a uuid drawn from a per-org table, and changing what
--    dedupes an Answer Library row is a product decision rather than a fix to
--    an unusable arbiter. This migration makes the existing key inferable and
--    changes nothing about which rows collide.
create unique index if not exists nonprofit_knowledge_base_source_ref_type_arbiter_key
  on public.nonprofit_knowledge_base (source_ref, source_type);

comment on index public.nonprofit_knowledge_base_source_ref_type_arbiter_key is
  'Conflict arbiter for the grant-kb-capture answer upsert (3 call sites). NOT partial: PostgREST sends a bare column list, so ON CONFLICT can never infer a predicated index, and the sibling nonprofit_knowledge_base_source_ref_type_uidx is partial on source_ref IS NOT NULL. Enforces the same rule by NULL distinctness.';
