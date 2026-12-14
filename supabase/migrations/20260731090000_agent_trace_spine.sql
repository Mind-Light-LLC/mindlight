-- Agent trace spine: step-level traces for every LLM surface, not just Phil.
--
-- WHY THIS EXISTS. `phil_turns` stores one row per turn (question, answer, tokens,
-- latency) and `phil_llm_calls` stores one row per provider call (cost, error
-- bucket). Neither records THE SEQUENCE: which read tool fired, in what order,
-- what it returned, whether the verifier stripped anything. Without that you
-- cannot diagnose why a turn was wrong, and loop 4's "analysis agent reads
-- traces and proposes improvements" has nothing rich enough to read.
--
-- These two tables are the missing middle. `agent_runs` is one row per agent
-- invocation across ANY surface (phil-v3, scout, content-designer, the
-- enrichment worker); `agent_spans` is the ordered step list inside a run.
--
-- ADDITIVE ONLY. No existing table, column, policy or function is altered. The
-- join back to existing telemetry is `correlation_id`, which `phil_llm_calls`
-- already carries, so this EXTENDS the current instrumentation rather than
-- replacing it. Nothing reads these tables yet, so nothing breaks if the writer
-- is disabled.
--
-- RETENTION SHIPS WITH THE SCHEMA, not later. Spans are the highest-volume rows
-- in the system: roughly 16KB per turn, which is ~18MB/month today but ~1.8GB
-- at 100x traffic. A trace store without a retention policy becomes a storage
-- incident, so the sweeper is installed in the same migration that creates the
-- tables.

-- ---------------------------------------------------------------------------
-- agent_runs
-- ---------------------------------------------------------------------------
create table if not exists public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  ended_at timestamptz,

  -- Row contract (docs/engineering/DATA_CONTRACT.md): every public.* row carries
  -- id / tenant_id / created_at / updated_at / deleted_at.
  --
  -- tenant_id is TEXT, not uuid. `nonprofits.id` is text, every one of the 15+
  -- conforming tables already on prod declares `tenant_id text not null`, and
  -- `_internal.is_member_of_tenant` takes `p_nonprofit_id text`. A uuid column
  -- here could not hold a nonprofit id at all.
  --
  -- There is deliberately NO separate nonprofit_id column: two tenant columns
  -- can disagree, and tenant_id is the one the RLS helper and the warehouse
  -- join on.
  tenant_id text not null,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,

  -- Join key to phil_llm_calls.correlation_id. Text to match that column.
  correlation_id text,

  -- Which agent surface produced this run. Free text on purpose: 13 surfaces
  -- exist today and a CHECK would need a migration every time one is added.
  surface text not null,

  user_id uuid,
  channel text,

  -- Coarse, CROSS-SURFACE lifecycle. Constrained because every surface must
  -- report these same four states or the table cannot be queried uniformly.
  status text not null default 'running'
    check (status in ('running', 'ok', 'error', 'aborted')),

  -- The SURFACE-NATIVE terminal state, unconstrained on purpose. Phil's envelope
  -- distinguishes completed / blocked / clarify / abstained, and all four are
  -- successful turns, so folding them into `status = 'ok'` would erase the
  -- difference between an answer and a deliberate abstention. Another surface
  -- will have its own vocabulary; a CHECK here would need a migration per
  -- surface, so the coarse column is constrained and this one is not.
  outcome text,
  error_bucket text,

  duration_ms integer,
  span_count integer not null default 0,
  total_tokens integer,
  cost_usd_estimate numeric(10, 6)
);

comment on table public.agent_runs is
  'One row per agent invocation, any surface. Joins to phil_llm_calls on correlation_id.';

create index if not exists agent_runs_created_at_idx
  on public.agent_runs (created_at desc);
create index if not exists agent_runs_tenant_created_idx
  on public.agent_runs (tenant_id, created_at desc);
create index if not exists agent_runs_correlation_idx
  on public.agent_runs (correlation_id) where correlation_id is not null;
create index if not exists agent_runs_surface_created_idx
  on public.agent_runs (surface, created_at desc);

-- ---------------------------------------------------------------------------
-- agent_spans
-- ---------------------------------------------------------------------------
create table if not exists public.agent_spans (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.agent_runs (id) on delete cascade,

  -- Row contract again. Denormalized from the parent run on purpose: it is what
  -- the warehouse joins on, and it lets span RLS resolve without a parent
  -- lookup on the hottest table in this pair.
  tenant_id text not null,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,

  -- Ordinal within the run. UNIQUE with run_id so a retry cannot silently
  -- interleave two orderings into one trace.
  seq integer not null,
  created_at timestamptz not null default now(),

  kind text not null
    check (kind in ('model_call', 'tool_call', 'retrieve', 'verify', 'stage_action', 'grade')),
  name text,
  status text not null default 'ok'
    check (status in ('ok', 'error', 'refused', 'budget_exceeded')),

  duration_ms integer,
  input_tokens integer,
  output_tokens integer,

  -- Previews are CLIPPED by the writer. Storing full tool payloads would put
  -- unbounded org data in a telemetry table and blow the retention budget.
  args_preview text,
  result_preview text,
  error_message text,

  constraint agent_spans_run_seq_uniq unique (run_id, seq)
);

comment on table public.agent_spans is
  'Ordered steps within an agent run. Previews are clipped by the writer, never full payloads.';

create index if not exists agent_spans_run_seq_idx
  on public.agent_spans (run_id, seq);
create index if not exists agent_spans_created_at_idx
  on public.agent_spans (created_at desc);

-- ---------------------------------------------------------------------------
-- RLS
--
-- Mirrors the role-floor pattern used by nonprofit_mission and
-- nonprofit_pillars: tier 0 or 1 (founder / owner / executive_director /
-- board_chair / admin / board_member) via nonprofit_team_role_tier, OR a
-- platform admin. Deliberately NOT the inline role array that phil_llm_calls
-- uses: that older shape hardcodes three role names and silently excludes
-- board_chair and board_member, who hold the same tier.
--
-- auth.uid() is wrapped in a scalar subselect so the planner hoists it to an
-- InitPlan and evaluates it once per query instead of once per row.
-- ---------------------------------------------------------------------------
alter table public.agent_runs enable row level security;
alter table public.agent_spans enable row level security;

-- THIS POLICY WAS BROKEN WHEN IT FIRST LANDED. It joined `nonprofit_team` on
-- `agent_runs.nonprofit_id`, a column this migration deliberately does not
-- create: tenant_id replaced it so two tenant columns could never disagree.
-- Applying it would have failed outright with
-- `column agent_runs.nonprofit_id does not exist`, so the trace spine could not
-- have deployed at all. Caught by reading the migration before applying it.
--
-- The correct predicate is the one the data contract names:
-- `_internal.is_member_of_tenant(tenant_id)`, not a bespoke auth.uid() join.
-- It is a MEMBERSHIP test rather than a role floor, which is the contract's
-- uniform tenant rule and the right default here: a trace holds the org's own
-- question and answer, already visible to its members in the Phil transcript.
drop policy if exists agent_runs_select_org_admins on public.agent_runs;
drop policy if exists agent_runs_select_tenant on public.agent_runs;
create policy agent_runs_select_tenant
  on public.agent_runs for select
  using (_internal.is_member_of_tenant(tenant_id) or _internal.is_platform_admin());

drop policy if exists agent_runs_service_role_all on public.agent_runs;
create policy agent_runs_service_role_all
  on public.agent_runs for all
  to service_role
  using (true) with check (true);

-- Spans carry their own tenant_id (denormalized from the parent run), so the
-- span rule is the SAME predicate rather than a parent-row lookup. The earlier
-- `exists (select 1 from agent_runs ...)` form only proved the parent row was
-- reachable, which is a weaker statement than "this tenant may read this span".
drop policy if exists agent_spans_select_via_run on public.agent_spans;
drop policy if exists agent_spans_select_tenant on public.agent_spans;
create policy agent_spans_select_tenant
  on public.agent_spans for select
  using (_internal.is_member_of_tenant(tenant_id) or _internal.is_platform_admin());

drop policy if exists agent_spans_service_role_all on public.agent_spans;
create policy agent_spans_service_role_all
  on public.agent_spans for all
  to service_role
  using (true) with check (true);

-- ---------------------------------------------------------------------------
-- Retention
--
-- Spans age out before runs: the step detail is what costs storage, while the
-- run summary stays queryable for long-range trend work at a fraction of the
-- size. Deletes are batched so the sweep can never take a long lock on a table
-- the live agent path is writing to.
-- ---------------------------------------------------------------------------
create or replace function public.sweep_agent_traces(
  span_retention_days integer default 90,
  run_retention_days integer default 365,
  batch_limit integer default 20000
)
returns table (spans_deleted integer, runs_deleted integer)
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_spans integer := 0;
  v_runs integer := 0;
begin
  with doomed as (
    select id from public.agent_spans
    where created_at < now() - make_interval(days => span_retention_days)
    limit batch_limit
  )
  delete from public.agent_spans s using doomed d where s.id = d.id;
  get diagnostics v_spans = row_count;

  -- Cascades to any spans still attached, which is why runs are swept second.
  with doomed as (
    select id from public.agent_runs
    where created_at < now() - make_interval(days => run_retention_days)
    limit batch_limit
  )
  delete from public.agent_runs r using doomed d where r.id = d.id;
  get diagnostics v_runs = row_count;

  return query select v_spans, v_runs;
end;
$$;

revoke all on function public.sweep_agent_traces(integer, integer, integer) from public, anon, authenticated;

comment on function public.sweep_agent_traces(integer, integer, integer) is
  'Batched retention sweep for agent traces. Spans age out at 90 days, run summaries at 365.';

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule('agent-trace-sweep')
      where exists (select 1 from cron.job where jobname = 'agent-trace-sweep');
    perform cron.schedule(
      'agent-trace-sweep',
      '40 3 * * *',
      $job$ SELECT public.sweep_agent_traces(); $job$
    );
  end if;
end;
$$;
