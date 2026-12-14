-- Persist the prompt-cache split on phil_llm_calls.
--
-- recordLlmCall already receives cacheReadTokens and cacheWriteTokens and folds
-- them into cost_usd_estimate at Anthropic's multipliers (writes 1.25x, reads
-- 0.1x), but it never stored the raw counts. So cache effectiveness was not
-- observable: establishing on 2026-08-04 that caching was costing 17 percent
-- MORE than it saved required algebraically backing the split out of
-- cost_usd_estimate, which only works while the pricing table is exact and the
-- model is in it.
--
-- Two additive nullable integer columns. NULL means "recorded before this
-- migration", which is distinct from 0 meaning "measured, and there was no
-- cache activity". Existing rows are left NULL rather than backfilled to 0,
-- because backfilling would assert a measurement that was never taken.
--
-- Additive only. No policy change: the table already has RLS on, with org-admin
-- SELECT scoped through nonprofit_team and writes restricted to service_role.

-- One column per statement on purpose. schema_attestation_gate's
-- pending-migration check parses the declaring statement and only sees the
-- FIRST add-column clause of a comma-continued ALTER TABLE, so the two-clause
-- form leaves the second column reading as undeclared and blocks the gate.
alter table public.phil_llm_calls
  add column if not exists cache_read_tokens integer;

alter table public.phil_llm_calls
  add column if not exists cache_write_tokens integer;

comment on column public.phil_llm_calls.cache_read_tokens is
  'Prompt tokens served from the provider cache on this call (billed ~0.1x the input rate). NULL for rows written before 2026-08-04; 0 means measured with no cache read.';

comment on column public.phil_llm_calls.cache_write_tokens is
  'Prompt tokens written to the provider cache on this call (billed ~1.25x the input rate on the 5 minute ephemeral cache). NULL for rows written before 2026-08-04; 0 means measured with no cache write.';
