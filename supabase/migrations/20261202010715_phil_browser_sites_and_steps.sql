-- 20261202010715_phil_browser_sites_and_steps.sql
--
-- Allocated by: npm run migrations:new -- phil_browser_sites_and_steps
--
-- WHY THIS EXISTS.
-- Schema for Phil using a real browser on outside grant portals (design:
-- docs/engineering/PHIL_COMPUTER_USE_DESIGN.md, cell G1, decisions recorded 2026-12-01).
-- Nothing reads these tables yet; the runner (G3), job handler (G4) and UI (G6) come later.
--
--   public.phil_browser_portals  Mind Light's catalog of outside portals. A portal is usable
--                                only after its terms of use pass review (decision 8). Draft
--                                approvals route to the grants lead, or the AOR on federal
--                                portals (decision 7). Platform rows: tenant_id is 'mindlight'.
--   public.phil_browser_sites    One row per org per connected portal: the org's allowlist entry,
--                                its mode ceiling (read or draft) and an opaque reference to the
--                                credential in the connector vault. Never a secret (decision 3).
--   public.phil_browser_steps    Append-only audit of every browser action: what, where, outcome,
--                                and the screenshot object key (kept 60 days by the S3 lifecycle
--                                rule, decision 5).
--
-- Who may reach what:
--   * Writes are service_role only, except that an active org admin or the owner may change
--     status on their own org's site row (pause, resume, retire). Connecting a site goes through
--     an Edge function that also writes the vault.
--   * Active org members (team, admins, owner) read their own org's sites and steps. Any signed-in
--     user reads the portal catalog, which holds no org data.
--   * Steps are append-only by grants: no role holds UPDATE or DELETE on phil_browser_steps;
--     rows leave only with their org (cascade). updated_at and deleted_at exist for the row
--     contract and are never written.
--   * A site may be active only while its portal's terms review has passed and may never exceed
--     the portal's mode ceiling (trigger, security invoker, reads only the catalog).
--
-- Additive only: three new tables, one trigger function, policies and indexes.

begin;

-- ---------------------------------------------------------------------------
-- 1. public.phil_browser_portals
-- ---------------------------------------------------------------------------

create table if not exists public.phil_browser_portals (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null default 'mindlight'
    constraint phil_browser_portals_platform_tenant
    check (tenant_id = 'mindlight'),
  portal_key text not null
    constraint phil_browser_portals_key_format
    check (portal_key ~ '^[a-z0-9_]{2,40}$'),
  display_name text not null
    constraint phil_browser_portals_display_name_length
    check (char_length(btrim(display_name)) between 1 and 120),
  domains text[] not null
    constraint phil_browser_portals_domains_shape
    check (
      cardinality(domains) between 1 and 20
      and array_to_string(domains, ',') ~ '^[a-z0-9]([a-z0-9.-]*[a-z0-9])?(,[a-z0-9]([a-z0-9.-]*[a-z0-9])?)*$'
    ),
  approver_role text not null default 'grants_lead'
    constraint phil_browser_portals_approver_role_check
    check (approver_role in ('grants_lead', 'aor')),
  mode_ceiling text not null default 'read'
    constraint phil_browser_portals_mode_ceiling_check
    check (mode_ceiling in ('read', 'draft')),
  terms_review_status text not null default 'pending'
    constraint phil_browser_portals_terms_status_check
    check (terms_review_status in ('pending', 'passed', 'failed')),
  terms_url text
    constraint phil_browser_portals_terms_url_https
    check (terms_url is null or (terms_url ~ '^https://' and char_length(terms_url) <= 2048)),
  terms_version text
    constraint phil_browser_portals_terms_version_length
    check (terms_version is null or char_length(terms_version) <= 200),
  terms_reviewed_by uuid references auth.users(id) on delete set null,
  terms_reviewed_at timestamptz,
  terms_review_note text
    constraint phil_browser_portals_terms_note_length
    check (terms_review_note is null or char_length(terms_review_note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint phil_browser_portals_portal_key_unique unique (portal_key),
  constraint phil_browser_portals_review_recorded
    check (
      terms_review_status = 'pending'
      or (terms_url is not null and terms_reviewed_at is not null)
    )
);

comment on table public.phil_browser_portals is
  'Catalog of outside portals Phil may open in a browser. Usable only when terms_review_status = '
  'passed. approver_role routes draft approvals (grants_lead, or aor for federal portals). '
  'Platform rows (tenant_id = mindlight). Signed-in users read; service_role writes. Cell G1, 2026-12-01.';

alter table public.phil_browser_portals enable row level security;

drop trigger if exists phil_browser_portals_updated_at on public.phil_browser_portals;
create trigger phil_browser_portals_updated_at
  before update on public.phil_browser_portals
  for each row execute function public.update_updated_at_column();

revoke all on table public.phil_browser_portals from public;
revoke all on table public.phil_browser_portals from anon;
revoke all on table public.phil_browser_portals from authenticated;
revoke all on table public.phil_browser_portals from service_role;
grant select on table public.phil_browser_portals to authenticated;
grant select, insert, update, delete on table public.phil_browser_portals to service_role;

drop policy if exists phil_browser_portals_select_signed_in on public.phil_browser_portals;
create policy phil_browser_portals_select_signed_in on public.phil_browser_portals
  as permissive for select to authenticated
  using (deleted_at is null);

-- ---------------------------------------------------------------------------
-- 2. public.phil_browser_sites
-- ---------------------------------------------------------------------------

create table if not exists public.phil_browser_sites (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  portal_key text not null
    references public.phil_browser_portals(portal_key) on delete restrict,
  mode_ceiling text not null default 'read'
    constraint phil_browser_sites_mode_ceiling_check
    check (mode_ceiling in ('read', 'draft')),
  credential_ref text
    constraint phil_browser_sites_credential_ref_length
    check (credential_ref is null or char_length(credential_ref) between 1 and 200),
  status text not null default 'active'
    constraint phil_browser_sites_status_check
    check (status in ('active', 'paused', 'retired')),
  connected_by uuid not null,
  connected_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on table public.phil_browser_sites is
  'Per-org allowlist of outside portals for Phil''s browser. INSERT is service_role only; an '
  'active org admin or the owner may UPDATE status and updated_at. Cell G1, 2026-12-01.';

comment on column public.phil_browser_sites.credential_ref is
  'Opaque connector vault item id, never a secret. The browser runner resolves it for one '
  'session; the model never sees the credential.';

create unique index if not exists phil_browser_sites_org_portal_live
  on public.phil_browser_sites (nonprofit_id, portal_key)
  where deleted_at is null;

create index if not exists phil_browser_sites_portal
  on public.phil_browser_sites (portal_key);

alter table public.phil_browser_sites enable row level security;

drop trigger if exists phil_browser_sites_updated_at on public.phil_browser_sites;
create trigger phil_browser_sites_updated_at
  before update on public.phil_browser_sites
  for each row execute function public.update_updated_at_column();

-- A site may be active only on a portal whose terms review passed, and never above the
-- portal's mode ceiling. Security invoker: it reads only the catalog, which every caller
-- that can write a site row may already read.
create or replace function public.phil_browser_sites_enforce_portal()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_status text;
  v_ceiling text;
begin
  select p.terms_review_status, p.mode_ceiling
    into v_status, v_ceiling
    from public.phil_browser_portals p
   where p.portal_key = new.portal_key
     and p.deleted_at is null;

  if new.status = 'active' and new.deleted_at is null and v_status is distinct from 'passed' then
    raise exception 'phil_browser_sites: portal % has no passed terms review', new.portal_key
      using errcode = 'check_violation';
  end if;

  if new.mode_ceiling = 'draft' and v_ceiling is distinct from 'draft' then
    raise exception 'phil_browser_sites: portal % allows read only', new.portal_key
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

revoke all on function public.phil_browser_sites_enforce_portal() from public, anon, authenticated;

drop trigger if exists phil_browser_sites_enforce_portal on public.phil_browser_sites;
create trigger phil_browser_sites_enforce_portal
  before insert or update on public.phil_browser_sites
  for each row execute function public.phil_browser_sites_enforce_portal();

revoke all on table public.phil_browser_sites from public;
revoke all on table public.phil_browser_sites from anon;
revoke all on table public.phil_browser_sites from authenticated;
revoke all on table public.phil_browser_sites from service_role;
grant select on table public.phil_browser_sites to authenticated;
grant update (status, updated_at) on table public.phil_browser_sites to authenticated;
grant select, insert, update, delete on table public.phil_browser_sites to service_role;

drop policy if exists phil_browser_sites_select_team on public.phil_browser_sites;
create policy phil_browser_sites_select_team on public.phil_browser_sites
  as permissive for select to authenticated
  using (
    deleted_at is null
    and (
      exists (
        select 1 from public.nonprofit_team nt
         where nt.nonprofit_id = phil_browser_sites.nonprofit_id
           and nt.profile_id = (select auth.uid())
           and nt.status = 'active'
      )
      or exists (
        select 1 from public.nonprofit_admins na
         where na.nonprofit_id = phil_browser_sites.nonprofit_id
           and na.user_id = (select auth.uid())
           and na.status = 'active'
      )
      or exists (
        select 1 from public.nonprofits n
         where n.id = phil_browser_sites.nonprofit_id
           and n.owner_id = (select auth.uid())
      )
    )
  );

drop policy if exists phil_browser_sites_update_admin on public.phil_browser_sites;
create policy phil_browser_sites_update_admin on public.phil_browser_sites
  as permissive for update to authenticated
  using (
    deleted_at is null
    and (
      exists (
        select 1 from public.nonprofit_admins na
         where na.nonprofit_id = phil_browser_sites.nonprofit_id
           and na.user_id = (select auth.uid())
           and na.status = 'active'
      )
      or exists (
        select 1 from public.nonprofits n
         where n.id = phil_browser_sites.nonprofit_id
           and n.owner_id = (select auth.uid())
      )
    )
  )
  with check (
    deleted_at is null
    and (
      exists (
        select 1 from public.nonprofit_admins na
         where na.nonprofit_id = phil_browser_sites.nonprofit_id
           and na.user_id = (select auth.uid())
           and na.status = 'active'
      )
      or exists (
        select 1 from public.nonprofits n
         where n.id = phil_browser_sites.nonprofit_id
           and n.owner_id = (select auth.uid())
      )
    )
  );

-- ---------------------------------------------------------------------------
-- 3. public.phil_browser_steps (append-only audit)
-- ---------------------------------------------------------------------------

create table if not exists public.phil_browser_steps (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  site_id uuid references public.phil_browser_sites(id) on delete restrict,
  job_id uuid references public.phil_jobs(id) on delete set null,
  governed_action_id uuid references public.governed_actions(id),
  session_id uuid not null,
  step_no integer not null
    constraint phil_browser_steps_step_no_range
    check (step_no between 1 and 10000),
  action text not null
    constraint phil_browser_steps_action_check
    check (action in (
      'navigate', 'read_page', 'sign_in', 'fill_field', 'upload_file',
      'click', 'save_draft', 'handoff', 'stop'
    )),
  target_role text
    constraint phil_browser_steps_target_role_length
    check (target_role is null or char_length(target_role) <= 80),
  target_name text
    constraint phil_browser_steps_target_name_length
    check (target_name is null or char_length(target_name) <= 300),
  url text not null
    constraint phil_browser_steps_url_https
    check (url ~ '^https://' and char_length(url) <= 2048),
  outcome text not null
    constraint phil_browser_steps_outcome_check
    check (outcome in ('ok', 'refused', 'error', 'handoff')),
  refusal_reason text
    constraint phil_browser_steps_refusal_reason_length
    check (refusal_reason is null or char_length(refusal_reason) <= 500),
  screenshot_key text
    constraint phil_browser_steps_screenshot_key_length
    check (screenshot_key is null or char_length(screenshot_key) <= 1024),
  model_call_id text
    constraint phil_browser_steps_model_call_id_length
    check (model_call_id is null or char_length(model_call_id) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint phil_browser_steps_refusal_has_reason
    check (outcome <> 'refused' or refusal_reason is not null),
  constraint phil_browser_steps_session_step_unique unique (session_id, step_no)
);

comment on table public.phil_browser_steps is
  'Append-only audit of every browser action Phil takes on an outside portal. No role holds '
  'UPDATE or DELETE; rows leave only with their org (cascade). updated_at and deleted_at exist '
  'for the row contract and are never written. screenshot_key names an S3 object kept 60 days '
  'by the bucket lifecycle rule. Org members read; service_role inserts. Cell G1, 2026-12-01.';

create index if not exists phil_browser_steps_org_created
  on public.phil_browser_steps (nonprofit_id, created_at desc);

create index if not exists phil_browser_steps_job
  on public.phil_browser_steps (job_id)
  where job_id is not null;

create index if not exists phil_browser_steps_site_created
  on public.phil_browser_steps (site_id, created_at desc)
  where site_id is not null;

create index if not exists phil_browser_steps_governed_action
  on public.phil_browser_steps (governed_action_id)
  where governed_action_id is not null;

alter table public.phil_browser_steps enable row level security;

revoke all on table public.phil_browser_steps from public;
revoke all on table public.phil_browser_steps from anon;
revoke all on table public.phil_browser_steps from authenticated;
revoke all on table public.phil_browser_steps from service_role;
grant select on table public.phil_browser_steps to authenticated;
grant select, insert on table public.phil_browser_steps to service_role;

drop policy if exists phil_browser_steps_select_team on public.phil_browser_steps;
create policy phil_browser_steps_select_team on public.phil_browser_steps
  as permissive for select to authenticated
  using (
    exists (
      select 1 from public.nonprofit_team nt
       where nt.nonprofit_id = phil_browser_steps.nonprofit_id
         and nt.profile_id = (select auth.uid())
         and nt.status = 'active'
    )
    or exists (
      select 1 from public.nonprofit_admins na
       where na.nonprofit_id = phil_browser_steps.nonprofit_id
         and na.user_id = (select auth.uid())
         and na.status = 'active'
    )
    or exists (
      select 1 from public.nonprofits n
       where n.id = phil_browser_steps.nonprofit_id
         and n.owner_id = (select auth.uid())
    )
  );

commit;
