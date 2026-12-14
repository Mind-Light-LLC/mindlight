-- 20260805044116_turn_context_citations.sql
--
-- Allocated by: npm run migrations:new -- turn_context_citations
--
-- Persist WHAT GROUNDED a turn, so a graded turn can eventually be replayed.
--
-- THE GAP. phil_turns records question, answer, skill, model, tokens, latency,
-- and citation_count. That last one is a NUMBER. The turn keeps what Phil said
-- and how many sources it leaned on, and throws away which ones. So a graded
-- turn cannot be re-run against its own grounding: you can either re-retrieve
-- live (the org's data has moved, so a grade delta conflates prompt change with
-- data drift) or run ungrounded (answers get worse for reasons unrelated to the
-- thing under test). Either way the delta looks authoritative and means nothing.
--
-- That blocks the whole learning loop. 147 grades exist and none of them can be
-- turned into a controlled comparison.
--
-- WHAT IS STORED, AND WHY NOT THE SNIPPETS. PhilV3Citation is documented as
-- "the typed, row-addressable reference the validator resolves against": every
-- variant carries a row id (rowId, programId, outcomeId, chunkId, ...). Storing
-- those references plus a digest is strictly better than storing the retrieved
-- text, for two independent reasons:
--
--   1. PII. RetrievedSource carries a `snippet`, which can hold donor names,
--      amounts and contact details. phil_turns has RLS enabled with ZERO
--      policies (service-role only), so copying snippets here would not expose
--      them to users, but account-erasure does NOT sweep phil_turns, so that
--      content would survive an erasure request. References carry no payload.
--   2. Replay honesty. A stored snippet lets a replay run against grounding
--      that no longer matches the live row and believe itself faithful. A
--      digest mismatch says so out loud.
--
-- Additive and nullable throughout: every existing row keeps NULL, which is
-- the honest reading of "this turn predates context capture".

alter table public.phil_turns
  add column if not exists context_citations jsonb;

alter table public.phil_turns
  add column if not exists context_digest text;

comment on column public.phil_turns.context_citations is
  'Row-addressable PhilV3Citation references that grounded this turn (kind plus row id), NOT the retrieved text. NULL means the turn predates context capture; an empty array means the turn was measured and genuinely cited nothing.';

comment on column public.phil_turns.context_digest is
  'Stable digest over the ordered citation references. Two turns sharing a digest were grounded in the same rows, which is the precondition for a controlled replay comparison. NULL for turns written before context capture.';
