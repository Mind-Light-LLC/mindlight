-- 20260903154835_phil_quality_review_optout.sql
--
-- Give a workspace a way to say "do not send our Phil conversations to a judge
-- model", and make that answer binding on EVERY reader.
--
-- WHAT WAS TRUE BEFORE THIS MIGRATION. Every Phil turn is stored verbatim in
-- `public.phil_turns` (`question`, `answer`). The hourly pg_cron job
-- `phil-grader-worker` reads those rows with the service key and posts them to
-- a judge model for scoring, and six scripts under `scripts/agents/evals/phil/`
-- do the same by hand. That is vendor-side automated review of customer
-- conversation content. It was disclosed nowhere in customer-facing copy and
-- there was no control over it. This migration is the control; the copy change
-- ships in the same cell.
--
-- THE FAILURE THIS PREVENTS: an opt-out that is decoration. There are two
-- reader paths and they do not share code.
--   1. `public.phil_grader_eligible_turns(text, integer)`, the SECURITY DEFINER
--      function the cron worker and the watchdog share.
--   2. The eval scripts, which hit `/rest/v1/phil_turns` DIRECTLY over PostgREST
--      with the service key and never touch that function at all.
-- Adding the predicate to (1) alone would have produced a switch in the settings
-- panel that stopped the cron job and left the scripts reading opted-out
-- conversations, which is worse than no switch: it would be a promise in the
-- privacy policy that a second code path quietly breaks. So the predicate is
-- written ONCE, in `public.phil_org_allows_quality_review`, and (1), (2) and the
-- backlog watchdog all call it.
--
-- WHAT A READER MUST NOT ASSUME.
--   - This is NOT fail-closed. A workspace with no setting, a malformed setting,
--     or no `nonprofits` row at all resolves to TRUE, meaning review continues.
--     That is deliberate: TRUE is today's behaviour, now disclosed and
--     controllable, not a new grant. Only an explicit boolean `false` opts out.
--   - `phil_grader_backlog(interval)` shares this predicate BY DESIGN. If you
--     ever change eligibility, change the backlog too in the same migration, or
--     the watchdog pages about turns the worker will never pick up. Both bodies
--     below were introspected live on 2026-09-03 with `pg_get_functiondef` and
--     are reproduced verbatim apart from the one added clause.
--   - The views are NOT a widening. `public.phil_turns` has row security ENABLED
--     with ZERO policies and grants to `service_role` only (verified 2026-09-03
--     with `npm run rls:truth -- public.phil_turns`). The views keep that
--     posture: `security_invoker = true` so row security still applies to the
--     invoker, plus an explicit revoke from `anon` and `authenticated`, because
--     a new relation in this database is born granted to `anon` and a migration
--     that only GRANTS is decoration.
--   - Applying this migration is REQUIRED before the settings toggle and the
--     privacy-policy paragraph in this cell are true. Until it runs, the eval
--     scripts fail loudly on a missing relation rather than silently reading the
--     base table. That is the intended direction of failure.
--
-- Additive only: one new function, two new views, two `create or replace` on
-- existing functions with their predicates preserved. No drops, no backfill.

-- ---------------------------------------------------------------------------
-- 1. The predicate, in ONE place
-- ---------------------------------------------------------------------------
create or replace function public.phil_org_allows_quality_review(p_nonprofit_id text)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  -- Reads as: review is allowed unless this workspace explicitly turned it off.
  --
  -- The jsonb-to-jsonb comparison is load-bearing and the obvious spellings are
  -- not. `team_settings` is a shared free-form bag written by three owners, so
  -- the key can hold a string, a number, or JSON null, and
  -- `(bag ->> 'k')::boolean` RAISES on all three. Guarding that cast with
  -- `jsonb_typeof(...) = 'boolean'` does NOT save it: Postgres does not promise
  -- to evaluate AND left to right, and the guarded version was proven to raise
  -- "cannot cast jsonb string to type boolean" against the live database on
  -- 2026-09-03. `-> 'k' = 'false'::jsonb` is total: it is false for every value
  -- that is not the JSON boolean false, including the STRING "false".
  select not exists (
    select 1
    from public.nonprofits n
    where n.id = p_nonprofit_id
      and n.team_settings -> 'philQualityReview' = 'false'::jsonb
  );
$$;

revoke all on function public.phil_org_allows_quality_review(text)
  from public, anon, authenticated;

comment on function public.phil_org_allows_quality_review(text) is
  'True unless nonprofits.team_settings.philQualityReview is the boolean false. '
  'FAIL-OPEN on purpose: absent, malformed, or missing-row all resolve to true, '
  'which is the behaviour that predates the setting. The single source for the '
  'grader worker, the backlog watchdog, and the eval-script views.';

-- ---------------------------------------------------------------------------
-- 2. The cron worker's eligibility, with the opt-out folded in
--
-- Body verbatim from the live definition on 2026-09-03 apart from the one added
-- clause. Do not "tidy" the probe-question filter: 693 of the first 748 turns
-- were that string and grading them bills forever to re-score one sentence.
-- ---------------------------------------------------------------------------
create or replace function public.phil_grader_eligible_turns(
  p_criteria_hash text,
  p_limit integer default 25
)
returns table (
  id uuid,
  nonprofit_id text,
  skill text,
  question text,
  answer text
)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select t.id, t.nonprofit_id, t.skill, t.question, t.answer
  from public.phil_turns t
  where coalesce(length(btrim(t.answer)), 0) >= 40
    -- The prod-truth-probe capability question, every 10 minutes forever.
    and t.question not like 'In one sentence, what would you help our team with today?%'
    and public.phil_org_allows_quality_review(t.nonprofit_id)
    and not exists (
      select 1 from public.phil_online_grades g
      where g.turn_id = t.id and g.criteria_hash = p_criteria_hash
    )
  order by t.created_at desc
  limit greatest(1, least(coalesce(p_limit, 25), 200));
$$;

revoke all on function public.phil_grader_eligible_turns(text, integer)
  from public, anon, authenticated;

comment on function public.phil_grader_eligible_turns(text, integer) is
  'Turns that should be graded under the given rubric hash. Excludes the '
  'prod-truth probe and any workspace that opted out of quality review.';

-- ---------------------------------------------------------------------------
-- 3. The watchdog's backlog, kept IDENTICAL
--
-- Same predicate or the dead-man alarms on work the worker is now forbidden to
-- do. This is the whole reason both functions were written in one migration in
-- the first place (20260731110000_grader_cron.sql, section 2).
-- ---------------------------------------------------------------------------
create or replace function public.phil_grader_backlog(
  p_older_than interval default interval '48 hours'
)
returns integer
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select count(*)::integer
  from public.phil_turns t
  where t.created_at < now() - p_older_than
    and coalesce(length(btrim(t.answer)), 0) >= 40
    and t.question not like 'In one sentence, what would you help our team with today?%'
    and public.phil_org_allows_quality_review(t.nonprofit_id)
    and not exists (select 1 from public.phil_online_grades g where g.turn_id = t.id);
$$;

revoke all on function public.phil_grader_backlog(interval)
  from public, anon, authenticated;

comment on function public.phil_grader_backlog(interval) is
  'Count of turns that should already be graded and are not, excluding '
  'workspaces that opted out. Must share phil_grader_eligible_turns'' predicate.';

-- ---------------------------------------------------------------------------
-- 4. The second reader path: a service-role-only view for the eval scripts
--
-- `online_grader.mjs`, `mine_preferences.mjs`, `runEmailTurns.mjs` (through
-- `emailTurnsLib.buildTurnsSql`) and `calibration/buildLabelSet.mjs` all read
-- the base table directly. They are repointed here in the same cell. Columns are
-- ENUMERATED rather than `t.*` so a later column on `phil_turns` cannot silently
-- widen what this view publishes, and so `create or replace` stays legal.
-- ---------------------------------------------------------------------------
create or replace view public.phil_turns_reviewable
with (security_invoker = true) as
select
  t.id,
  t.created_at,
  t.nonprofit_id,
  t.session_id,
  t.run_id,
  t.user_id,
  t.channel,
  t.question,
  t.answer,
  t.skill,
  t.status,
  t.provider,
  t.model,
  t.prompt_tokens,
  t.completion_tokens,
  t.latency_ms,
  t.citation_count,
  t.context_citations,
  t.context_digest,
  t.correlation_id
from public.phil_turns t
where public.phil_org_allows_quality_review(t.nonprofit_id);

revoke all on public.phil_turns_reviewable from anon, authenticated, public;
grant select on public.phil_turns_reviewable to service_role;

comment on view public.phil_turns_reviewable is
  'phil_turns minus every workspace that turned off Phil quality review. The '
  'ONLY table the eval scripts may read: the base table bypasses the opt-out. '
  'Carries verbatim conversation content, so it is service_role only.';

-- ---------------------------------------------------------------------------
-- 5. The export path
--
-- `export_preferences_jsonl.mjs` emits preference pairs in a fine-tuning data
-- FORMAT. Nothing in this repo fine-tunes anything today, and the public claim
-- is "We do not train any model on your workspace", so the export is currently
-- analysis. It is still the highest-consequence read of the three, because a
-- file on someone's disk outlives the setting that produced it. It gets the same
-- predicate at the database, not a filter in the script.
-- ---------------------------------------------------------------------------
create or replace view public.phil_preferences_exportable
with (security_invoker = true) as
select
  p.id,
  p.nonprofit_id,
  p.profile_id,
  p.assistant_run_id,
  p.conversation_id,
  p.skill_key,
  p.context_hash,
  p.prompt,
  p.chosen,
  p.rejected,
  p.chosen_metadata,
  p.rejected_metadata,
  p.source,
  p.grade,
  p.notes,
  p.metadata,
  p.created_at
from public.phil_preferences p
where public.phil_org_allows_quality_review(p.nonprofit_id);

revoke all on public.phil_preferences_exportable from anon, authenticated, public;
grant select on public.phil_preferences_exportable to service_role;

comment on view public.phil_preferences_exportable is
  'phil_preferences minus every workspace that turned off Phil quality review. '
  'The only source export_preferences_jsonl.mjs may read. Pairs are derived '
  'from verbatim conversation text, so it is service_role only.';

-- PostgREST caches the schema; without this the new views 404 until the next
-- reload and the repointed scripts look broken rather than un-deployed.
notify pgrst, 'reload schema';
