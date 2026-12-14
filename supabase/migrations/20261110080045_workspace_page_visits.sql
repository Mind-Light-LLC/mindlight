-- 20261110080045_workspace_page_visits.sql
--
-- Allocated by: npm run migrations:new -- workspace_page_visits
--
-- Workspace page visits: when each person last opened each workspace page.
--
-- Why this exists
--   Home's card "Since you last looked" shows what changed since the person
--   last looked. Dishant decided on 2026-11-09 to store each person's last visit
--   rather than use a fixed window. Nothing stores it today: on 2026-11-10 no
--   relation or column in the live database records a page visit.
--
-- The model
--   One row per person, organization and page. last_visited_at is the server's
--   clock at the latest visit. page_key names a workspace page (home, programs,
--   grants, donors, financials). The closed list lives in TypeScript
--   (WORKSPACE_CARD_TABS); the database checks only the key pattern, as
--   workspace_workflow_placements does, so a new page needs no migration.
--   deleted_at is the row contract's soft delete: a soft-deleted row reads as no
--   visit, and the next visit brings it back.
--
-- Who may reach it
--   RLS on. A person reads, adds and updates only their own rows, and only for
--   an organization _internal.is_member_of_tenant() lists for them, the check
--   public.people_served_count() uses. Nobody deletes: no DELETE grant and no
--   DELETE policy. Rows leave by cascade with the account (auth.users, the order
--   account erasure already relies on) or the organization. No service-role
--   path: nothing is granted to service_role and no policy names it.
--
-- mark_workspace_page_visit(nonprofit, page) records a visit at the server's
-- clock and returns the visit before it, in one statement. SECURITY INVOKER, so
-- the caller's grants and the policies below decide what it may touch. Its body
-- names no _internal object: authenticated has no USAGE on that schema, and the
-- policies already make the membership check.
--
-- Born open: a new public table or function gets grants for authenticated and
-- service_role by default, and for anon too when supabase_admin creates it
-- (pg_default_acl, 2026-11-10). The revokes are load-bearing.
--
-- Additive only.

create table if not exists public.workspace_page_visits (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text generated always as (nonprofit_id) stored,
  user_id uuid not null references auth.users(id) on delete cascade,
  page_key text not null,
  last_visited_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint workspace_page_visits_one_per_page unique (user_id, nonprofit_id, page_key),
  constraint workspace_page_visits_page_key_check check (page_key ~ '^[a-z][a-z0-9.-]{0,79}$')
);

comment on table public.workspace_page_visits is
  'When each person last opened each workspace page of an organization. One row per person, organization and page. Read and written only by the person, while they are a member.';

create index if not exists workspace_page_visits_nonprofit
  on public.workspace_page_visits (nonprofit_id);

drop trigger if exists workspace_page_visits_touch_updated_at on public.workspace_page_visits;
create trigger workspace_page_visits_touch_updated_at
  before update on public.workspace_page_visits
  for each row execute function public.update_updated_at_column();

alter table public.workspace_page_visits enable row level security;
revoke all on table public.workspace_page_visits from public, anon, authenticated, service_role;
grant select on table public.workspace_page_visits to authenticated;
grant insert (user_id, nonprofit_id, page_key, last_visited_at)
  on table public.workspace_page_visits to authenticated;
grant update (last_visited_at, deleted_at)
  on table public.workspace_page_visits to authenticated;

drop policy if exists workspace_page_visits_select_own on public.workspace_page_visits;
create policy workspace_page_visits_select_own
  on public.workspace_page_visits for select to authenticated
  using (user_id = (select auth.uid()) and _internal.is_member_of_tenant(nonprofit_id));

drop policy if exists workspace_page_visits_insert_own on public.workspace_page_visits;
create policy workspace_page_visits_insert_own
  on public.workspace_page_visits for insert to authenticated
  with check (user_id = (select auth.uid()) and _internal.is_member_of_tenant(nonprofit_id));

drop policy if exists workspace_page_visits_update_own on public.workspace_page_visits;
create policy workspace_page_visits_update_own
  on public.workspace_page_visits for update to authenticated
  using (user_id = (select auth.uid()) and _internal.is_member_of_tenant(nonprofit_id))
  with check (user_id = (select auth.uid()) and _internal.is_member_of_tenant(nonprofit_id));

create or replace function public.mark_workspace_page_visit(p_nonprofit_id text, p_page_key text)
returns table (previous_visit_at timestamptz, visited_at timestamptz)
language sql
volatile
security invoker
set search_path = ''
as $$
  with previous as (
    select v.last_visited_at
    from public.workspace_page_visits v
    where v.user_id = auth.uid()
      and v.nonprofit_id = p_nonprofit_id
      and v.page_key = p_page_key
      and v.deleted_at is null
  ),
  recorded as (
    insert into public.workspace_page_visits as v (user_id, nonprofit_id, page_key, last_visited_at)
    values (auth.uid(), p_nonprofit_id, p_page_key, now())
    on conflict (user_id, nonprofit_id, page_key)
    do update set last_visited_at = excluded.last_visited_at, deleted_at = null
    returning v.last_visited_at
  )
  select (select p.last_visited_at from previous p), r.last_visited_at
  from recorded r;
$$;
revoke all on function public.mark_workspace_page_visit(text, text) from public, anon, service_role;
grant execute on function public.mark_workspace_page_visit(text, text) to authenticated;
comment on function public.mark_workspace_page_visit(text, text) is
  'Record that the caller opened a workspace page of an org now, by the server clock, and return the visit before it (null on a first visit). Invoker rights: RLS limits it to the caller''s own row in an org they belong to.';
