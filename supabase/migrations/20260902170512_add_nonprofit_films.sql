-- Story films become a collection.
--
-- The profile has held ONE film since it had films at all: `nonprofits.video_url`,
-- a scalar, rendered by a single `ProfileFilm`. An organization with two films
-- has nowhere to put the second one.
--
-- `nonprofits.secondary_videos` (json) already exists and is already SELECTed by
-- fetchDiscoveryProfile, and is rendered nowhere. It is empty on all 630 live
-- organizations. It is not used here: an untyped array cannot carry a per-film
-- public flag or an order without inventing a shape inside the JSON, and those
-- are exactly what the composer needs to give films the same per-record switches
-- programs, events and campaigns already have.
--
-- Preflight and the live evidence behind every choice below:
--   docs/schema/nonprofit-films-attestation.md
--
-- Additive only. Nothing is dropped, and `video_url` keeps working untouched;
-- the backfill copies it in rather than moving it, so a rollback of the code
-- leaves the existing profile exactly as it is.

create table if not exists public.nonprofit_films (
  id uuid primary key default gen_random_uuid(),
  -- TEXT, not uuid. Live ids are a mix of uuids and slugs
  -- ('la-regional-food-bank'), so a uuid key fails on real rows.
  nonprofit_id text not null references public.nonprofits (id) on delete cascade,
  /*
   * The row contract (docs/engineering/DATA_CONTRACT.md) wants tenant_id on
   * every public row. TEXT, not the uuid the gate's message names: the live
   * convention is text and holds the nonprofit id, verified on workspace_files,
   * whose tenant_id reads 'la-regional-food-bank' and 'mind-light-test-nonprofit'.
   * Live ids are a mix of uuids and slugs, so uuid could not hold them anyway,
   * and the gate's own fixture declares `tenant_id text not null`.
   *
   * GENERATED, so it cannot drift from nonprofit_id and no caller can forget to
   * set it. workspace_files carries the same value in both columns and relies on
   * the application to keep them equal.
   */
  tenant_id text not null generated always as (nonprofit_id) stored,
  title text,
  -- 'link'    a YouTube or Vimeo url, embedded through filmEmbed's allowed hosts
  -- 'library' a film the org already has, by workspace_files id
  source text not null default 'link',
  video_url text,
  asset_id uuid references public.workspace_files (id) on delete set null,
  show_in_public_profile boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Soft delete, per the row contract. null = live.
  deleted_at timestamptz,
  constraint nonprofit_films_source_valid check (source in ('link', 'library')),
  -- A row must actually carry the thing its source claims. Without this a
  -- 'library' film with no asset renders an empty frame on a public profile.
  constraint nonprofit_films_source_shape check (
    (source = 'link' and video_url is not null and asset_id is null)
    or (source = 'library' and asset_id is not null)
  )
);

create index if not exists nonprofit_films_org_order_idx
  on public.nonprofit_films (nonprofit_id, sort_order)
  where deleted_at is null;

-- ── Grants ────────────────────────────────────────────────────────────────
--
-- REVOKE FIRST, and this is not defensive noise. Verified on the sibling table:
-- `anon` holds SELECT, INSERT, UPDATE and DELETE on public.nonprofit_programs,
-- because the default ACL grants them on every new relation. A migration that
-- only ever GRANTs is decoration; the privileges are already there.
revoke all on public.nonprofit_films from anon, authenticated;
grant select on public.nonprofit_films to anon;
grant select, insert, update, delete on public.nonprofit_films to authenticated;

-- ── RLS ───────────────────────────────────────────────────────────────────
alter table public.nonprofit_films enable row level security;

-- Anonymous visitors see published films and nothing else.
create policy nonprofit_films_select_anon on public.nonprofit_films
  for select to anon
  using (show_in_public_profile = true and deleted_at is null);

-- A signed-in person sees published films, plus every film on an organization
-- whose public profile they may edit.
create policy nonprofit_films_select_authenticated on public.nonprofit_films
  for select to authenticated
  using (
    (show_in_public_profile = true and deleted_at is null)
    or is_admin()
    or exists (
      select 1 from public.nonprofits n
      where n.id = nonprofit_films.nonprofit_id
        and (
          n.owner_id = (select auth.uid())
          or n.pending_owner_id = (select auth.uid())
          or n.id in (
            select na.nonprofit_id from public.nonprofit_admins na
            where na.user_id = (select auth.uid()) and na.status = 'active'
          )
        )
    )
  );

/*
 * Writes: the same authority that governs the public profile itself, read
 * verbatim from nonprofits_update_authenticated_norm. Films ARE public profile
 * content, so anyone who may edit the profile may edit its films, and nobody
 * else.
 *
 * `status = 'active'` on nonprofit_admins is deliberate and load-bearing: 22
 * policies once omitted it, which left revoked admins still writing.
 *
 * Stated as three separate policies rather than one FOR ALL. SEC-01 exists
 * because a FOR ALL policy on a table carrying an authority column hands over
 * every verb at once, and a guard written for one verb then misses the others.
 *
 * INLINED rather than wrapped in a helper, and repeated four times on purpose. A
 * new SECURITY DEFINER function is a new security surface SEC-02 would have to
 * assess; this predicate already exists in exactly this form on `nonprofits`,
 * so repeating it adds no reachability that table does not already grant.
 * Reading `public.nonprofits` inside the subquery is safe: its SELECT policy for
 * `authenticated` is `(is_admin() OR true OR true)`, verified live, so the row
 * is always visible to the check.
 */
create policy nonprofit_films_insert_authenticated on public.nonprofit_films
  for insert to authenticated
  with check (
    is_admin()
    or exists (
      select 1
      from public.nonprofits n
      where n.id = nonprofit_films.nonprofit_id
        and (
          n.owner_id = (select auth.uid())
          or n.pending_owner_id = (select auth.uid())
          or n.id in (
            select na.nonprofit_id
            from public.nonprofit_admins na
            where na.user_id = (select auth.uid()) and na.status = 'active'
          )
        )
    )
  );

create policy nonprofit_films_update_authenticated on public.nonprofit_films
  for update to authenticated
  using (
    is_admin()
    or exists (
      select 1
      from public.nonprofits n
      where n.id = nonprofit_films.nonprofit_id
        and (
          n.owner_id = (select auth.uid())
          or n.pending_owner_id = (select auth.uid())
          or n.id in (
            select na.nonprofit_id
            from public.nonprofit_admins na
            where na.user_id = (select auth.uid()) and na.status = 'active'
          )
        )
    )
  )
  with check (
    is_admin()
    or exists (
      select 1
      from public.nonprofits n
      where n.id = nonprofit_films.nonprofit_id
        and (
          n.owner_id = (select auth.uid())
          or n.pending_owner_id = (select auth.uid())
          or n.id in (
            select na.nonprofit_id
            from public.nonprofit_admins na
            where na.user_id = (select auth.uid()) and na.status = 'active'
          )
        )
    )
  );

create policy nonprofit_films_delete_authenticated on public.nonprofit_films
  for delete to authenticated
  using (
    is_admin()
    or exists (
      select 1
      from public.nonprofits n
      where n.id = nonprofit_films.nonprofit_id
        and (
          n.owner_id = (select auth.uid())
          or n.pending_owner_id = (select auth.uid())
          or n.id in (
            select na.nonprofit_id
            from public.nonprofit_admins na
            where na.user_id = (select auth.uid()) and na.status = 'active'
          )
        )
    )
  );

-- ── Backfill ──────────────────────────────────────────────────────────────
--
-- COPIES the existing scalar in; it does not move it. `nonprofits.video_url`
-- keeps its value and keeps working, so rolling the code back leaves every
-- profile exactly as it is today. Live at the time of writing: 1 organization
-- of 630 has a film (All Peoples Community Center), so this inserts one row.
--
-- `show_in_public_profile = true` preserves current behaviour: a film in that
-- column renders today whenever the `film` block is on, so a backfilled row
-- that defaulted to false would silently take an organization's film off its
-- profile the moment the new block started reading this table.
insert into public.nonprofit_films (nonprofit_id, title, source, video_url, show_in_public_profile, sort_order)
select n.id, 'Story film', 'link', n.video_url, true, 0
from public.nonprofits n
where coalesce(n.video_url, '') <> ''
  and not exists (
    select 1 from public.nonprofit_films f
    where f.nonprofit_id = n.id and f.video_url = n.video_url
  );

comment on table public.nonprofit_films is
  'Story films on a public profile. Replaces the nonprofits.video_url scalar, which is retained and still populated. secondary_videos (json) is NOT used: it cannot carry a per-film public flag or an order.';
