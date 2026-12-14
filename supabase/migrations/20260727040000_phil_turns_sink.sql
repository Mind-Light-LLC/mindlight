-- Phil v3 per-turn persistence sink.
--
-- Context. Every real-run grading instrument (online grader, preference miner,
-- scorecard, replay) samples phil_assistant_runs, a table only the retired
-- legacy runtimes wrote. The live v3 engine never writes it, so live Phil
-- activity was structurally invisible to the entire grade-real-runs pipeline
-- (2026-07-26 audit: 92 stale rows, 0 in 7 days, while phil_llm_calls saw 482
-- calls in the same window). This table is the v3-native sink: one row per
-- completed chat turn, written fail-soft by phil-v3 alongside the envelope.
--
-- Access. Service-role only, deliberately: the row carries the user's question
-- and Phil's answer verbatim, which is conversation content. Clients read
-- conversations from their own session surfaces; the graders read this table
-- with the service key. RLS is enabled with no policies and all grants revoked,
-- the same intentionally-locked posture as the sector-corpus tables.
--
-- Additive only. No existing table, policy, or grant is touched.

create table if not exists public.phil_turns (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  nonprofit_id text not null,
  session_id text,
  run_id text,
  user_id uuid,
  channel text not null default 'web',
  question text not null,
  answer text not null,
  skill text,
  status text not null,
  provider text,
  model text,
  prompt_tokens integer,
  completion_tokens integer,
  latency_ms integer,
  citation_count integer not null default 0
);

create index if not exists idx_phil_turns_created
  on public.phil_turns (created_at desc);
create index if not exists idx_phil_turns_org_created
  on public.phil_turns (nonprofit_id, created_at desc);
create index if not exists idx_phil_turns_run
  on public.phil_turns (run_id);

alter table public.phil_turns enable row level security;
revoke all on public.phil_turns from anon, authenticated;

comment on table public.phil_turns is
  'Phil v3 per-turn sink (question, answer, skill, status, usage). Written fail-soft by the phil-v3 chat path; sampled by the eval graders with the service key. Service-role only by design: RLS on, zero policies, grants revoked.';
