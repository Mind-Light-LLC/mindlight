-- film_briefs: the saved service brief behind the /work-with-us login door.
--
-- A nonprofit answers three questions, sees the service we recommend with its
-- starting price, and can sign in with an email code to keep the brief and
-- come back to it. This is the table the door writes. One row per user, upsert
-- on owner, because the product surface is "your saved brief", singular.
--
-- Security posture, stated before the DDL per .claude/rules/security-truth.md:
--   WHO MAY REACH IT: the authenticated owner of the row, and nobody else.
--   anon: nothing. Other authenticated users: nothing (owner_id predicate).
--   service_role: full, for ops reading briefs to follow up.
--   Verbs granted to authenticated: SELECT, INSERT, UPDATE. No DELETE (the
--   surface has no delete; removing the grant removes the verb entirely, so a
--   policy gap cannot reopen it), no TRUNCATE, no REFERENCES, no TRIGGER.
--   Verified live 2026-08-18 before writing this file: default ACLs grant
--   anon/authenticated arwdDxtm on every new public table (from BOTH
--   supabase_admin and postgres grantors), so the REVOKEs below are the real
--   guard and the policies are the per-row filter behind them.
--
-- Not an authority table: no role/owner_id-as-privilege column is consulted by
-- anything; owner_id scopes rows, it does not grant capability. SEC-01/SEC-06
-- do not tighten further here.

create table public.film_briefs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  -- The raw picks, exactly as the page's Selections shape: {goal, audience, shape}.
  selections jsonb not null check (jsonb_typeof(selections) = 'object'),
  -- The composed plain-English sentence, denormalized so a human reading the
  -- table (or an ops email) never has to re-run the composer to know the ask.
  brief_text text,
  -- The recommended band and whether they picked it or we derived it.
  band_id text,
  confidence text check (confidence is null or confidence in ('stated', 'derived')),
  org_name text check (org_name is null or char_length(org_name) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint film_briefs_one_per_owner unique (owner_id)
);

comment on table public.film_briefs is
  'Saved service briefs from /work-with-us. One row per signed-in user; RLS owner-only.';

-- Reuses the live helper verified by pg_get_functiondef on 2026-08-18; this
-- migration creates no function of its own.
create trigger film_briefs_set_updated_at
  before update on public.film_briefs
  for each row execute function public.update_updated_at_column();

alter table public.film_briefs enable row level security;

-- New tables are born granted to anon AND authenticated via two default ACLs
-- (verified live; see header). Strip everything, then grant back the minimum.
revoke all on table public.film_briefs from public;
revoke all on table public.film_briefs from anon;
revoke all on table public.film_briefs from authenticated;

grant select, insert, update on table public.film_briefs to authenticated;

-- Per-verb policies rather than FOR ALL (SEC-01 discipline), owner-scoped,
-- auth.uid() wrapped in a scalar subquery for the initplan optimization.
create policy film_briefs_select_own
  on public.film_briefs
  for select
  to authenticated
  using (owner_id = (select auth.uid()));

create policy film_briefs_insert_own
  on public.film_briefs
  for insert
  to authenticated
  with check (owner_id = (select auth.uid()));

create policy film_briefs_update_own
  on public.film_briefs
  for update
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
