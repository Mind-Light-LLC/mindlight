-- 20260806164406_signup_attribution.sql
--
-- Allocated by: npm run migrations:new -- signup_attribution
--
-- Signup attribution: one row per person, recording how they first heard about
-- Mind Light, answered during onboarding.
--
-- WHY THIS EXISTS
--   Nothing in this repo has ever recorded acquisition channel. We know how many
--   workspaces exist and nothing about where any of them came from, so there is
--   no way to tell a channel that works from one that does not, and every
--   decision about where to spend attention has been made blind. This table is
--   the smallest thing that answers "where did they hear about us", asked at the
--   one moment the person is already in a form and the answer is still fresh.
--
-- WHAT IT IS NOT
--   Not analytics telemetry. This is a self-reported answer a human typed or
--   picked, and it is stored as such. Nothing infers it from a referrer header,
--   a UTM parameter, or a fingerprint, and no code should later start doing so
--   under this table's name. If UTM capture is wanted it is a different column
--   set with a different truth claim, because a machine-derived source and a
--   human-reported one disagree often and averaging them produces a number that
--   describes neither.
--
--   It is also not an authority table. Nothing reads it to decide what anyone
--   may do. It carries no role, no owner_id, no user_type, which is why the
--   grants below can be ordinary per-verb self-scoped policies.
--
-- WHAT EACH COLUMN DOES
--   - user_id      auth.users(id), and the row's whole scope. Defaults to
--                  auth.uid() so the browser never names a user, and carries a
--                  UNIQUE index so the answer is one row that can be revised,
--                  never a pile of duplicates from a double click or a retry.
--                  ON DELETE CASCADE, so account erasure takes it with the user
--                  and there is no orphan record of a deleted person.
--   - channel      The top-level answer. Closed vocabulary, pinned by the CHECK
--                  below, because this is the dimension the metric groups by and
--                  a typo here silently splits a channel in two.
--   - detail       The second-level answer where one exists ('linkedin' under
--                  'social', 'chatgpt' under 'ai_assistant'). Constrained to a
--                  slug SHAPE, not to a per-channel vocabulary, and that is a
--                  deliberate trade: a CASE expression enumerating every
--                  sub-option would make adding one platform a migration, and
--                  this list will churn with the market. The vocabulary lives in
--                  src/features/onboarding-chain/attributionCatalog.ts and is the
--                  single writer. The cost is honest and stated: a client bug
--                  could store a slug that means nothing. The CHECK cannot catch
--                  that; a `select distinct detail` can.
--   - detail_text  Free text for the answers no list can hold ("which podcast?",
--                  "who told you?"). Capped at 200 characters in the database as
--                  well as the client, so the cap is a fact rather than a habit.
--   - created_at   When they answered.
--   - updated_at   Maintained by the trigger below; moves if they revise.
--
--   No nonprofit_id column. It would be null exactly when it is most wanted,
--   because the question is answered while provisioning is still in flight, and
--   `profiles.nonprofit_id` already joins from user_id. A column that is
--   sometimes null and always derivable is a column that will be trusted and
--   should not be.
--
-- RLS
--   RLS on, default deny, authenticated only, anon revoked. A person may read
--   and write their own row and no other, enforced by
--   `user_id = (select auth.uid())` on every verb. The (select ...) wrapper is
--   not cosmetic: a bare auth.uid() re-evaluates per row, which is the initplan
--   regression this repo has already fixed once across its policies.
--
--   Each verb gets its own policy rather than one FOR ALL, so a later tightening
--   has somewhere to land. There is deliberately NO delete policy for
--   authenticated: the row is the answer to a question they already agreed to
--   answer, erasure is handled by the CASCADE above, and nothing in the product
--   offers "unsay it". service_role keeps a FOR ALL policy for the erasure and
--   reporting paths.
--
--   Platform staff read the metric through service_role, not through a policy.
--   _internal.is_platform_admin() was considered and left out: it would put a
--   function call on every row of every read of this table for no gain, since
--   the only consumer that reads across users is a report that already runs with
--   the service key.
--
-- IDEMPOTENCY
--   create table / index use IF NOT EXISTS. Postgres has no IF NOT EXISTS for
--   CREATE POLICY or CREATE TRIGGER, so those are preceded by DROP ... IF EXISTS
--   to keep the migration re-runnable.

create table if not exists public.signup_attribution (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  channel text not null,
  detail text,
  detail_text text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One answer per person. Also the conflict target the client's upsert infers,
-- so revising the answer updates the row instead of raising 23505.
create unique index if not exists signup_attribution_user_uidx
  on public.signup_attribution (user_id);

-- Grouping the metric by channel is the whole point of the table.
create index if not exists idx_signup_attribution_channel
  on public.signup_attribution (channel, created_at desc);

-- The closed vocabulary, pinned here rather than only in the bundle. The client
-- catalog in src/features/onboarding-chain/attributionCatalog.ts (ATTRIBUTION_CHANNELS)
-- must stay in lockstep with this list. A drift raises 23514 on insert, which is
-- the intended loud failure rather than a silently stored channel nothing counts.
alter table public.signup_attribution
  drop constraint if exists signup_attribution_channel_check;
alter table public.signup_attribution
  add constraint signup_attribution_channel_check
  check (channel in (
    'search',
    'ai_assistant',
    'social',
    'friend',
    'nonprofit',
    'event',
    'podcast',
    'newsletter',
    'article',
    'consultant',
    'funder',
    'mind_light',
    'other'
  ));

-- Shape, not vocabulary. See the column note above for why.
alter table public.signup_attribution
  drop constraint if exists signup_attribution_detail_check;
alter table public.signup_attribution
  add constraint signup_attribution_detail_check
  check (detail is null or detail ~ '^[a-z0-9_]{1,40}$');

alter table public.signup_attribution
  drop constraint if exists signup_attribution_detail_text_check;
alter table public.signup_attribution
  add constraint signup_attribution_detail_text_check
  check (detail_text is null or char_length(detail_text) <= 200);

alter table public.signup_attribution enable row level security;

-- This table is never written by a logged-out visitor. The question is asked
-- after the verification code is accepted, so there is always a session.
revoke all on public.signup_attribution from anon;

drop policy if exists "signup_attribution_select_own" on public.signup_attribution;
create policy "signup_attribution_select_own" on public.signup_attribution for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "signup_attribution_insert_own" on public.signup_attribution;
create policy "signup_attribution_insert_own" on public.signup_attribution for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "signup_attribution_update_own" on public.signup_attribution;
create policy "signup_attribution_update_own" on public.signup_attribution for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "signup_attribution_service_all" on public.signup_attribution;
create policy "signup_attribution_service_all" on public.signup_attribution for all to service_role
  using (true) with check (true);

drop trigger if exists set_signup_attribution_updated_at on public.signup_attribution;
create trigger set_signup_attribution_updated_at
  before update on public.signup_attribution
  for each row execute function public.update_updated_at_column();

comment on table public.signup_attribution is
  'Self-reported acquisition channel, answered once during onboarding. One row per user. Not derived from referrers or UTM parameters.';

-- end of migration: signup_attribution
