-- phil_user_settings — one row per person, holding how Phil should behave for them.
--
-- WHY THIS TABLE EXISTS. Settings > Phil AI shipped nine controls (tone, writing
-- style, automation, proactive, verbose, grant discovery, audit logs, short-term
-- memory, long-term distillation) that wrote to `localStorage` under the key
-- `phil_settings` and were labelled "Saved on this device". Two things were
-- wrong with that, and they compound:
--
--   1. Of the nine, exactly ONE ever reached the runtime. `philDashboardTacticalTurn`
--      forwards `responseLength` and nothing else, so tone, temperature,
--      proactivity, memory and grant discovery were inert everywhere. Four of the
--      keys (`grantDiscovery`, `shortTermMemory`, `longTermDistillation`, and the
--      `automation` mapping) are not even read back by `DEFAULT_PHIL_SETTINGS`,
--      so they round-tripped to nothing on the client too.
--   2. Being per-device, they could not follow a person to another browser and
--      were invisible to anything server-side.
--
-- Founder direction 2026-08-13: "make sure that's completely dialed in, that it
-- actually works, and that it actually affects the way Phil interacts with the
-- users (because I don't think it does that yet)." It did not.
--
-- NOT `phil_preferences`. That name is a false friend: it is the preference
-- MINING table (chosen / rejected pairs with a context hash, for offline
-- grading) and has nothing to do with a person's settings. Verified against
-- prod on 2026-08-13; it holds 0 rows and 17 columns of training data.
--
-- SCOPE: per PERSON, not per organization. Tone and verbosity are how someone
-- likes to be spoken to and follow them across every workspace they belong to.
-- Org-wide guardrails (what Phil may read, remember and act on) already live in
-- the Governance panel and are deliberately not merged into this table.

create table if not exists public.phil_user_settings (
  -- The profile IS the identity here, so it is the primary key: one row per
  -- person, and an upsert cannot race itself into two rows.
  profile_id uuid primary key references public.profiles (id) on delete cascade,

  -- How Phil speaks. Bounded to known values at the database, not just in the
  -- UI, because the edge reads this column straight into a system prompt and an
  -- unbounded string there is a prompt-injection surface rather than a setting.
  tone text not null default 'professional'
    check (tone in ('professional', 'conversational', 'urgent', 'clinical')),

  -- How much Phil writes. These three are the values the aware loop's
  -- LENGTH_RULES already keys on, so the column and the prompt cannot drift.
  response_length text not null default 'concise'
    check (response_length in ('concise', 'balanced', 'detailed')),

  -- How much Phil does without being asked. 'minimal' answers only what was
  -- asked; 'moderate' may name an obvious next step; 'proactive' may surface
  -- something the user did not ask about. This governs PROMPTING only. It is
  -- not an authorization: every write still goes through the staged-commit
  -- approval path regardless of what is set here.
  proactivity text not null default 'moderate'
    check (proactivity in ('minimal', 'moderate', 'proactive')),

  -- Whether Phil may bring up grant opportunities unprompted.
  grant_discovery boolean not null default true,

  -- Whether Phil may carry what it learned in this conversation forward.
  short_term_memory boolean not null default true,

  -- Whether Phil may distil durable facts into org memory over time.
  long_term_memory boolean not null default true,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.phil_user_settings is
  'Per-person Phil behaviour settings, read by the phil-v3 edge function on every turn. Scope is the PERSON, not the organization; org-wide guardrails live in the governance surface.';

-- ── RLS ────────────────────────────────────────────────────────────────────
-- Owner-only, and stated per command rather than FOR ALL. A FOR ALL policy on a
-- table keyed by a user id is exactly the shape SEC-01 exists to catch, and the
-- repo has already shipped one guard that was a verb too narrow because nobody
-- enumerated the commands. Four commands, four policies, each one readable on
-- its own.
alter table public.phil_user_settings enable row level security;

drop policy if exists phil_user_settings_select_own on public.phil_user_settings;
create policy phil_user_settings_select_own
  on public.phil_user_settings for select
  to authenticated
  -- Wrapped in a scalar subquery so the planner hoists it to an InitPlan and
  -- evaluates auth.uid() once per statement instead of once per row.
  using (profile_id = (select auth.uid()));

drop policy if exists phil_user_settings_insert_own on public.phil_user_settings;
create policy phil_user_settings_insert_own
  on public.phil_user_settings for insert
  to authenticated
  with check (profile_id = (select auth.uid()));

drop policy if exists phil_user_settings_update_own on public.phil_user_settings;
create policy phil_user_settings_update_own
  on public.phil_user_settings for update
  to authenticated
  using (profile_id = (select auth.uid()))
  -- WITH CHECK as well as USING: without it, a row you own could be updated to
  -- carry someone else's profile_id, which USING alone never re-examines.
  with check (profile_id = (select auth.uid()));

drop policy if exists phil_user_settings_delete_own on public.phil_user_settings;
create policy phil_user_settings_delete_own
  on public.phil_user_settings for delete
  to authenticated
  using (profile_id = (select auth.uid()));

-- ── GRANTS ─────────────────────────────────────────────────────────────────
-- A new table in this project is BORN granted to anon AND authenticated,
-- including TRUNCATE, via the schema default privileges. Revoking anon alone is
-- the documented trap, so both roles are stripped first and then granted back
-- exactly what they need.
--
-- anon gets NOTHING: a signed-out visitor has no Phil settings to read, and this
-- table joins to profiles.
revoke all on public.phil_user_settings from anon, authenticated;
grant select, insert, update, delete on public.phil_user_settings to authenticated;

-- ── updated_at ─────────────────────────────────────────────────────────────
create or replace function public.phil_user_settings_touch()
returns trigger
language plpgsql
-- SECURITY INVOKER (the default, stated) and an empty search_path: this runs on
-- every write, so it must not be a definer surface and must not resolve an
-- unqualified name through a caller-controlled path.
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Born granted to PUBLIC, same trap as the table. It is a trigger function; no
-- caller ever needs EXECUTE.
revoke all on function public.phil_user_settings_touch() from public, anon, authenticated;

drop trigger if exists phil_user_settings_touch on public.phil_user_settings;
create trigger phil_user_settings_touch
  before update on public.phil_user_settings
  for each row execute function public.phil_user_settings_touch();
