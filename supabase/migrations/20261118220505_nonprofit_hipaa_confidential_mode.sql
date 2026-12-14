-- 20261118220505_nonprofit_hipaa_confidential_mode.sql
--
-- Allocated by: npm run migrations:new -- nonprofit_hipaa_confidential_mode
--
-- Add an explicit workspace-level HIPAA / confidential-client-data boundary flag
-- on `public.nonprofits` (`hipaa_or_confidential_mode`), defaulting to `false`
-- so existing workspaces experience zero behavior change until enabled.
--
-- Also fold `hipaa_or_confidential_mode` into `public.phil_org_allows_quality_review(text)`
-- so that enabling confidential/HIPAA mode immediately and unconditionally opts the
-- workspace out of:
--   1. `public.phil_grader_eligible_turns(text, integer)` (hourly online judge cron)
--   2. `public.phil_grader_backlog(interval)` (watchdog count)
--   3. `public.phil_turns_reviewable` (eval script view)
--   4. `public.phil_preferences_exportable` (preference export view)
-- regardless of whatever `nonprofits.team_settings.philQualityReview` holds.
--
-- Additive only: one `add column if not exists`, column-level revokes from
-- `public` and `anon`, and one `create or replace function` preserving the live
-- signature, `search_path`, and `service_role`-only execute ACL.

alter table public.nonprofits
  add column if not exists hipaa_or_confidential_mode boolean not null default false;

revoke select (hipaa_or_confidential_mode),
       insert (hipaa_or_confidential_mode),
       update (hipaa_or_confidential_mode)
  on public.nonprofits
  from public, anon;

comment on column public.nonprofits.hipaa_or_confidential_mode is
  'When true, workspace data is subject to HIPAA or confidential-beneficiary handling: '
  'non-BAA AI/search subprocessors (OpenRouter, Exa, Together, xAI, direct non-BAA APIs) '
  'must fail closed at the Edge boundary, and Phil quality review / export is forced off.';

create or replace function public.phil_org_allows_quality_review(p_nonprofit_id text)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  -- Review is allowed unless this workspace enabled `hipaa_or_confidential_mode`
  -- OR explicitly set `team_settings.philQualityReview` to JSON boolean `false`.
  --
  -- Keep the jsonb-to-jsonb equality `-> 'philQualityReview' = 'false'::jsonb`
  -- rather than casting `->>` to boolean: `team_settings` is a shared bag and
  -- Postgres does not guarantee left-to-right boolean short-circuiting.
  select not exists (
    select 1
    from public.nonprofits n
    where n.id = p_nonprofit_id
      and (
        n.hipaa_or_confidential_mode is true
        or n.team_settings -> 'philQualityReview' = 'false'::jsonb
      )
  );
$$;

revoke all on function public.phil_org_allows_quality_review(text)
  from public, anon, authenticated;

grant execute on function public.phil_org_allows_quality_review(text)
  to service_role;

comment on function public.phil_org_allows_quality_review(text) is
  'False whenever nonprofits.hipaa_or_confidential_mode is true or '
  'nonprofits.team_settings.philQualityReview is the JSON boolean false. '
  'Single eligibility gate shared by phil_grader_eligible_turns, '
  'phil_grader_backlog, phil_turns_reviewable, and phil_preferences_exportable.';

notify pgrst, 'reload schema';
