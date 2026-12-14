-- 20260826004833_phil_turns_correlation_id.sql
--
-- Give `phil_turns` the join key that ties a turn to its trace.
--
-- ADDITIVE: one nullable column plus one index. No backfill, no destructive
-- alter, no RLS change. Existing rows keep NULL, which honestly means "written
-- before the key existed" rather than "not traced".
--
-- WHY. The trace spine (`agent_runs` / `agent_spans`) and the turn record
-- (`phil_turns`) have never been joinable, so no question of the form "what did
-- this turn actually read" could be answered. Measured on prod 2026-08-25:
-- of 376 August turns only 43 carried a `run_id` at all, and NOT ONE of those
-- joined `agent_runs.correlation_id`. They are different identifiers:
-- `agent_runs.correlation_id` is the per-request id (`59855d3ee482`), while
-- `phil_turns.run_id` is `envelope.meta.runId`, a UUID that repeats across
-- turns (`a1b28ad2-...` appears on three separate turns with three separate
-- session ids). `run_id` is left alone precisely because it means something
-- else; silently repurposing a populated column is how the next reader gets a
-- number that looks right and is not.
--
-- WHAT IT UNBLOCKS. Structural grounding now emits `retrieve` spans, so
-- `agent_spans` records which capabilities were read FOR the model rather than
-- BY it. That measurement is per-turn or it is nothing, and this column is the
-- join that makes it per-turn.

alter table public.phil_turns
  add column if not exists correlation_id text;

comment on column public.phil_turns.correlation_id is
  'Per-request id, joins agent_runs.correlation_id. NULL on rows written before 2026-08-26. Distinct from run_id (envelope.meta.runId), which is not per-turn unique.';

-- The access pattern is "given a turn, find its spans" and the reverse, both
-- point lookups on a table that is append-only and already small.
create index if not exists phil_turns_correlation_id_idx
  on public.phil_turns (correlation_id)
  where correlation_id is not null;
