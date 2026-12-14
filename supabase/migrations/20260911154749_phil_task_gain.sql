-- 20260911154749_phil_task_gain.sql
--
-- Allocated by: npm run migrations:new -- phil_task_gain
--
-- Lever one of "Mind Light's Five Levers": every Phil turn carries its
-- OUTCOME (did the human accept, edit, or discard what Phil produced), its
-- COST (USD, from the same per-call estimate phil_llm_calls already keeps),
-- and enough timing to compute the gain per task instance,
--
--   a = ln( baseline minutes / (AI minutes + review minutes) )
--
-- per skill and per org. Nothing here changes what Phil says. It changes what
-- we know about what Phil said.
--
-- THREE OBJECTS, ALL ADDITIVE.
--
--   1. _internal.phil_task_baselines   one row per registered skill: how many
--      minutes the task takes a person WITHOUT Phil. Seeded with confidence
--      'unknown' and NULL minutes for every skill. No number is invented here:
--      an unknown baseline reads as NULL gain downstream, never as zero and
--      never as a guess. A CHECK forbids a row that claims 'unknown' while
--      carrying a number, because that combination is exactly the invented
--      figure this table exists to refuse.
--
--      WHY _internal AND NOT public. docs/engineering/DATA_CONTRACT.md says
--      lookup tables that genuinely have no tenant live in _internal when the
--      app does not consume them, and this one has no tenant (a skill's
--      baseline is a fact about the task, not about an org) and is consumed
--      only by the view below. The public-schema row contract (id, tenant_id,
--      updated_at, deleted_at) is written for tenant-scoped row tables; a text
--      nonprofit_id cannot be represented by its uuid tenant_id, which is the
--      same reason finance_approval_policies was allowlisted. The allowlist
--      file is claimed by a live sibling cell (finance-invoice-execution), so
--      the documented _internal placement is the honest path available now.
--      Baselines are set by an operator over SQL; there is no browser path to
--      this table, which is also true of every other _internal object.
--
--   2. public.phil_turns gains outcome / review_ms / cost_usd. All nullable.
--      Every existing row keeps NULL, which honestly means "written before the
--      outcome was captured", never "discarded" and never "free".
--
--   3. public.v_phil_skill_gain_monthly   the per (org, skill, month) rollup:
--      turns, accepted, edited, discarded, baseline_known, minutes_saved,
--      gain_log, cost_usd, prompt_tokens, completion_tokens.
--
-- ACCESS. Verified against production 2026-09-11 before this file was written
-- (see .claude/plans/phil-gain-telemetry/schema-attestation.md): phil_turns
-- has RLS on, exactly one policy ("Org admins can read their own Phil turns",
-- SELECT to authenticated), and authenticated holds SELECT only. So the view
-- is security_invoker, which means it can never become a definer leak over
-- phil_turns (see .claude/rules/security-truth.md on definer views). It is
-- nonetheless SERVICE-ROLE ONLY for now, for two reasons. First, the baseline
-- table it joins is service-role only, so an org admin invoking the view
-- would read every baseline as unknown and every gain as NULL: a page of
-- nothing. Second, every baseline IS unknown today. Opening the view to org
-- admins is a one-line grant in a later cell, once a baseline exists worth
-- showing, and the invoker posture means that grant inherits phil_turns' own
-- org policy rather than needing one of its own.
--
-- BORN-OPEN. Every new relation here is born granted to anon and authenticated
-- by the public default ACL (anon=rxtm, authenticated=arwdDxtm), and _internal
-- carries no default ACL at all. Grants are revoked explicitly on every object
-- rather than relying on either fact staying true.
--
-- DEPLOY ORDER. Landing this file ships nothing. Apply it to prod BEFORE the
-- turn sink that writes cost_usd deploys, or every insert names a column that
-- does not exist yet and the sink fails soft on every turn. Then
-- `npm run types:supabase`.
--
-- Additive and idempotent. No existing policy, grant, or column is touched.

-- ---------------------------------------------------------------------------
-- 1. Baselines: one row per registered skill, all unknown.
-- ---------------------------------------------------------------------------

-- Present on prod (owner postgres, no anon or authenticated USAGE, verified
-- 2026-09-11); stated so a fresh local database applies this file cleanly.
create schema if not exists _internal;

create table if not exists _internal.phil_task_baselines (
  skill text primary key,
  -- Minutes a person spends on this task without Phil. NULL until measured
  -- or estimated by a named source. Never a default, never a guess.
  baseline_minutes numeric null,
  -- Where the number came from (a study, a customer interview, a timed run).
  source text null,
  confidence text not null default 'unknown'
    check (confidence in ('measured', 'estimated', 'unknown')),
  notes text null,
  updated_at timestamptz not null default now(),
  -- A baseline that claims to be unknown may not carry a number, and a
  -- positive number is the only meaningful baseline.
  constraint phil_task_baselines_minutes_positive
    check (baseline_minutes is null or baseline_minutes > 0),
  constraint phil_task_baselines_unknown_has_no_minutes
    check (confidence <> 'unknown' or baseline_minutes is null)
);

comment on table _internal.phil_task_baselines is
  'Minutes a person spends on a Phil skill''s task WITHOUT Phil, one row per registered skill. Seeded unknown (NULL minutes) on 2026-09-11; a NULL baseline reads as NULL gain in v_phil_skill_gain_monthly, never as zero. Service-role only: RLS on, zero policies, grants revoked. Set by an operator over SQL with a named source and confidence.';

comment on column _internal.phil_task_baselines.confidence is
  'measured (timed against real operators), estimated (a named source, not a measurement), or unknown (the seed; baseline_minutes must be NULL).';

-- The registered skill wave, read from the phil-v3 registry
-- (supabase/functions/phil-v3/lib/deps.ts) and the built-in recipe catalog
-- (recipeSkillName: slug with underscores) on 2026-09-11. grant_search is
-- retired from the router but still emits turns as an in-turn tool, and 24
-- live rows in the last 90 days carry it, so it keeps a row. Org-built recipes
-- (org_*) are per-org and are not seeded; the view's LEFT JOIN reports them
-- with baseline_known = false.
insert into _internal.phil_task_baselines (skill)
values
  ('appeal_draft'),
  ('appeal_letter'),
  ('artifact_board_report'),
  ('artifact_meeting_minutes'),
  ('assist'),
  ('board_agenda'),
  ('build_card'),
  ('build_surface'),
  ('campaign_draft'),
  ('donor_brief'),
  ('expense_categorize'),
  ('finance_coding_queue'),
  ('finance_health'),
  ('functional_expense'),
  ('grant_draft'),
  ('grant_live_scan'),
  ('grant_outcome'),
  ('grant_review'),
  ('grant_search'),
  ('grant_spend'),
  ('grant_submit'),
  ('impact_story'),
  ('loi_draft'),
  ('mission_edit'),
  ('mission_seed'),
  ('payroll_split'),
  ('program_health'),
  ('program_intake'),
  ('progress_report'),
  ('skill_builder'),
  ('stewardship_draft'),
  ('strategize'),
  ('surface_edit'),
  ('thank_you_letter'),
  ('transaction_match')
on conflict (skill) do nothing;

alter table _internal.phil_task_baselines enable row level security;
revoke all on _internal.phil_task_baselines from public, anon, authenticated;
grant select, insert, update on _internal.phil_task_baselines to service_role;

-- ---------------------------------------------------------------------------
-- 2. The turn carries its outcome, its review time, and its cost.
-- ---------------------------------------------------------------------------

alter table public.phil_turns
  add column if not exists outcome text;

alter table public.phil_turns
  add column if not exists review_ms integer;

alter table public.phil_turns
  add column if not exists cost_usd numeric;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'phil_turns_outcome_check'
  ) then
    alter table public.phil_turns
      add constraint phil_turns_outcome_check
      check (outcome is null or outcome in ('accepted', 'edited', 'discarded'));
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'phil_turns_review_ms_nonnegative'
  ) then
    alter table public.phil_turns
      add constraint phil_turns_review_ms_nonnegative
      check (review_ms is null or review_ms >= 0);
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'phil_turns_cost_usd_nonnegative'
  ) then
    alter table public.phil_turns
      add constraint phil_turns_cost_usd_nonnegative
      check (cost_usd is null or cost_usd >= 0);
  end if;
end
$$;

comment on column public.phil_turns.outcome is
  'What the human did with the turn: accepted (used as produced), edited (used after changes), discarded (not used). NULL means not yet recorded, which is every row written before 2026-09-11 and every turn whose staged action has not been decided. Written by recordTurnOutcome in _shared/philTurnGain.ts; the wire-up from the staged-action decision paths is a follow-up cell.';

comment on column public.phil_turns.review_ms is
  'Wall-clock milliseconds the human spent reviewing before deciding. NULL when unmeasured. Adds to latency_ms to form the AI-side minutes in the gain formula.';

comment on column public.phil_turns.cost_usd is
  'Estimated provider cost of this turn in USD. Preferred source is the sum of phil_llm_calls.cost_usd_estimate for the same correlation_id (cache-aware, concrete model); fallback is MODEL_PRICING applied to the envelope token triple. An ESTIMATE, priced from MODEL_PRICING, not from an invoice. NULL when neither source had usage.';

-- The sink looks up a turn's calls by correlation_id on every turn. phil_turns
-- already carries the mirror index (phil_turns_correlation_id_idx); without
-- this one the lookup is a sequential scan of a table that grows with every
-- call.
create index if not exists phil_llm_calls_correlation_id_idx
  on public.phil_llm_calls (correlation_id)
  where correlation_id is not null;

-- ---------------------------------------------------------------------------
-- 3. Gain per (org, skill, month).
-- ---------------------------------------------------------------------------

-- AI minutes for a turn: model latency plus human review, in minutes. NULL when
-- latency was never measured, so an unmeasured turn drops out of the sums
-- rather than reading as instantaneous. Floored at 0.01 min inside the log so a
-- sub-second turn cannot produce an unbounded gain.
--
-- Semantics, stated once:
--   turns          every row, whatever its outcome
--   accepted/edited/discarded   counts by outcome; rows with NULL outcome are in
--                  turns only
--   baseline_known the skill has a non-NULL baseline
--   minutes_saved  over accepted + edited only: baseline minus AI minutes.
--                  Discarded and undecided turns add zero. NULL when the
--                  baseline is unknown.
--   gain_log       average of ln(baseline / AI minutes) over accepted + edited.
--                  NULL when the baseline is unknown. Discarded turns are not
--                  in the average: they earned nothing, and they cost in full.
--   cost_usd       every row, whatever its outcome. A discarded turn costs the
--                  same as an accepted one.
create or replace view public.v_phil_skill_gain_monthly
with (security_invoker = true) as
select
  t.nonprofit_id,
  t.skill,
  date_trunc('month', t.created_at) as month,
  count(*) as turns,
  count(*) filter (where t.outcome = 'accepted') as accepted,
  count(*) filter (where t.outcome = 'edited') as edited,
  count(*) filter (where t.outcome = 'discarded') as discarded,
  (b.baseline_minutes is not null) as baseline_known,
  case
    when b.baseline_minutes is null then null
    else sum(
      case
        when t.outcome in ('accepted', 'edited')
          then b.baseline_minutes
               - (t.latency_ms + coalesce(t.review_ms, 0)) / 60000.0
        else 0
      end
    )
  end as minutes_saved,
  case
    when b.baseline_minutes is null then null
    else avg(
      case
        when t.outcome in ('accepted', 'edited')
          then ln(
            b.baseline_minutes
            / greatest((t.latency_ms + coalesce(t.review_ms, 0)) / 60000.0, 0.01)
          )
      end
    )
  end as gain_log,
  sum(t.cost_usd) as cost_usd,
  sum(t.prompt_tokens) as prompt_tokens,
  sum(t.completion_tokens) as completion_tokens
from public.phil_turns t
left join _internal.phil_task_baselines b on b.skill = t.skill
group by t.nonprofit_id, t.skill, date_trunc('month', t.created_at), b.baseline_minutes;

comment on view public.v_phil_skill_gain_monthly is
  'Phil gain per (nonprofit_id, skill, month): turns and outcome counts, minutes_saved and gain_log = avg ln(baseline / (latency + review)) over accepted + edited turns (NULL while the skill''s baseline is unknown), cost_usd and token sums over every turn. security_invoker over phil_turns and _internal.phil_task_baselines; service-role only until a baseline exists worth showing an org admin.';

revoke all on public.v_phil_skill_gain_monthly from public, anon, authenticated;
grant select on public.v_phil_skill_gain_monthly to service_role;
