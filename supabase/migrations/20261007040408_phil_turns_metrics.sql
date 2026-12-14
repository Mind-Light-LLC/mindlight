-- 20261007040408_phil_turns_metrics.sql
--
-- Allocated by: npm run migrations:new -- phil_turns_metrics
--
-- ONE MEASUREMENT DOCUMENT PER PHIL TURN. Phil cannot be tuned without numbers,
-- and phil_turns already carries the outcome columns (status, latency_ms,
-- tokens, cost_usd, verify_stats) but not the shape of the turn: how long the
-- person waited before anything appeared, which model TIER answered, how many
-- tools the model chose to call against its read and action budgets, how much
-- of the prompt was served from the provider cache, and the turn's error
-- bucket. Those are what a latency, cost or routing change is judged by, and
-- before this column each one was either a console line or not recorded.
--
-- Written by supabase/functions/phil-v3/lib/turnMetrics.ts (built) and
-- turnSink.ts (persisted), cell PHIL-MEASURE. The writer is fail-soft and
-- retries the insert WITHOUT this column when PostgREST reports it missing, so
-- code that reaches production before this migration is applied loses the
-- metrics, never the turn row.
--
-- ADDITIVE: one nullable jsonb column on a table that already has RLS on (with
-- the org-admin read policy from 20260903154933). No backfill, no index yet;
-- `npm run phil:health` scans by created_at. NULL means "written before this
-- existed" or "the writer could not build it", never "nothing happened".
--
-- Shape (v1, documented at the source of truth, TurnMetricsV1 in
-- supabase/functions/phil-v3/lib/turnMetrics.ts). Counts and timings only,
-- never question or answer text:
--   { v, wallMs, coreLatencyMs, firstEventMs, firstTextMs, tier, modelId,
--     provider, toolCalls, toolErrors, groundingReads, readsUsed, readBudget,
--     actionsStaged, actionBudget, end, errorBucket, strippedSentences,
--     stripRatio, tokens: { prompt, completion, cacheRead, cacheWrite },
--     costUsd }
--
-- No explicit commit in this file.

alter table public.phil_turns
  add column if not exists turn_metrics jsonb;

comment on column public.phil_turns.turn_metrics is
  'Per-turn measurement document (TurnMetricsV1, phil-v3/lib/turnMetrics.ts): wall and first-output timings, model tier and id, tool calls against read and action budgets, error bucket, verifier strip count, token split including cache, cost. Counts only, never text. NULL = written before this existed or not built.';
