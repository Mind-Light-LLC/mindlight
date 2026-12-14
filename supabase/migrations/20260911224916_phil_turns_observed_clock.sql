-- 20260911224916_phil_turns_observed_clock.sql
--
-- Allocated by: npm run migrations:new -- phil_turns_observed_clock
--
-- THE ORG CLOCK, cell 2 of 5 (docs/engineering/ADR_ORG_CLOCK.md, section 4.1
-- step 1). Cell 1 (20260911191251) gave every organization a Lamport clock on
-- its Trail. This column records, per Phil turn, the organization's clock at
-- the moment the turn started reading: the promise "this answer reflects every
-- event through this number and nothing after it".
--
-- WHY A COLUMN AND NOT A JOIN. `phil_turns` already records what a turn read
-- (context_citations) and which spans ran (correlation_id). Neither says AS OF
-- WHAT. Without this, an honest-answer grade cannot tell "Phil missed the
-- import" from "the import landed after Phil looked", and the approval card of
-- cell 3 has nothing to compare a proposal against.
--
-- The value is the clock read ONCE at turn start, before grounding and before
-- any tool call. Every read in the turn happens after it, so every read
-- reflects at least everything through it: a LOWER bound on what the answer
-- saw, which is the honest direction to be wrong in (a false "changed since
-- you looked", never a missed one). Per-read clocks are a later refinement.
--
-- ADDITIVE: one nullable column, no backfill, no index (the access pattern is
-- by turn, never by clock). NULL means "written before this existed" or "the
-- clock read failed", never "the turn saw nothing". Rows written from now on by
-- the aware path carry it; non-aware skills leave it NULL.
--
-- No explicit commit in this file.

alter table public.phil_turns
  add column if not exists observed_clock bigint;

comment on column public.phil_turns.observed_clock is
  'The organization''s logical clock (audit.org_clocks) when this turn started '
  'reading. A lower bound on the history the answer reflects: everything through '
  'this number was committed before any read in the turn. NULL on rows written '
  'before 20260911224916, on non-aware skills, and when the clock read failed. '
  'Never a duration; never shown to people as a number.';
