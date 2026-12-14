-- Phil org skills: pin the `slug` column to the composer-token shape and lock
-- member writes down to lifecycle columns, so the DB `slug` and the `recipe`
-- jsonb `slug` can only diverge through the governed `skill_builder` commit
-- (which stamps the column FROM `recipe.slug`), and an org member's session
-- can never rewrite the recipe the Edge parses. This is the structural half
-- of the "composer advertises a /token the Edge cannot route" fix.
--
-- The client menu (`src/features/phil/runtime/philOrgSkillsCatalog.ts`) and the
-- Edge loader (`supabase/functions/phil-v3/lib/orgSkillRecipes.ts`) both derive
-- the token from `recipe.slug` and cross-check it against this column (skipping
-- the row on a mismatch). The CHECK below ensures the column always carries a
-- usable kebab token, and the column-restricted UPDATE grant keeps `recipe` and
-- `slug` on the audited service-role-only commit channel, so the cross-check
-- fires only on a drift or a tamper, never on ordinary member usage.
--
-- Shape mirror of `SKILL_SLASH_PATTERN` in
-- `supabase/functions/_shared/philV3/skills/workspace.ts` and the client mirror
-- in `src/features/phil/runtime/philOrgSkillsCatalog.ts`: /^[a-z][a-z0-9-]{1,39}$/.
-- Existing rows are all committed by `skill_builder`, which validates the
-- recipe (and so the slug) through `parsePhilSkillRecipe` BEFORE inserting, so
-- the CHECK already holds on every existing row.
--
-- Posture is unchanged: members read their org's skills and manage lifecycle
-- (enable/disable + soft-delete) through `philOrgSkillsApi.setStatus` /
-- `.remove` (which touch only `status` and `deleted_at`); there is still NO
-- authenticated insert (creation rides the service-role `skill_builder` commit,
-- which bypasses RLS and these grants). RLS stays on; the "Team can update"
-- policy still gates WHICH rows a member may touch. The column grant below
-- gates WHICH COLUMNS: both must pass, and `service_role` (RLS-bypassing, full
-- grant) is unaffected.
--
-- No em dashes.

begin;

-- 1. Slug shape CHECK --------------------------------------------------------
-- Pinned to the same kebab shape the Edge parser and the client mirror
-- enforce on `recipe.slug`, so the column IS a usable composer token whenever
-- it agrees with the jsonb (and the cross-check elsewhere skips it when it
-- does not).
do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.phil_org_skills'::regclass
       and conname = 'phil_org_skills_slug_shape'
  ) then
    alter table public.phil_org_skills
      add constraint phil_org_skills_slug_shape
      check (slug ~ '^[a-z][a-z0-9-]{1,39}$');
  end if;
end $$;

comment on constraint phil_org_skills_slug_shape on public.phil_org_skills is
  'The slug column is the composer token (when it agrees with recipe.slug), so '
  'it is pinned to the same kebab shape SKILL_SLASH_PATTERN enforces on the '
  'recipe. The client menu and the Edge loader both derive the token from '
  'recipe.slug and cross-check it against this column. Added by '
  '20261103120000.';

-- 2. Restrict member UPDATEs to lifecycle columns -----------------------------
-- Strip the born-open UPDATE grant, then grant back only the two lifecycle
-- columns the Settings panel toggles. `recipe`, `slug`, `title`, `description`,
-- and `order_index` are the Edge's routing authority, so they stay on the
-- service-role `skill_builder` commit channel. The `update_updated_at_column`
-- trigger sets `updated_at` from inside the trigger (not the SET clause), so
-- it does not need an UPDATE grant on `updated_at` (same convention as
-- `phil_notify_prefs` in 20261012121554).
revoke update on table public.phil_org_skills from anon;
revoke update on table public.phil_org_skills from authenticated;
grant update (status, deleted_at) on table public.phil_org_skills to authenticated;
grant select, insert, update, delete on table public.phil_org_skills to service_role;

-- 3. Post-conditions ---------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.phil_org_skills'::regclass
       and conname = 'phil_org_skills_slug_shape'
  ) then
    raise exception 'post-condition: phil_org_skills_slug_shape CHECK is missing';
  end if;
  if has_table_privilege('authenticated', 'public.phil_org_skills', 'UPDATE') then
    raise exception 'post-condition: authenticated still holds table-level UPDATE on phil_org_skills';
  end if;
  if has_column_privilege('authenticated', 'public.phil_org_skills', 'recipe', 'UPDATE') then
    raise exception 'post-condition: authenticated still holds UPDATE on phil_org_skills.recipe';
  end if;
  if has_column_privilege('authenticated', 'public.phil_org_skills', 'slug', 'UPDATE') then
    raise exception 'post-condition: authenticated still holds UPDATE on phil_org_skills.slug';
  end if;
  if not has_column_privilege('authenticated', 'public.phil_org_skills', 'status', 'UPDATE') then
    raise exception 'post-condition: authenticated lost UPDATE on phil_org_skills.status';
  end if;
  if not has_column_privilege('authenticated', 'public.phil_org_skills', 'deleted_at', 'UPDATE') then
    raise exception 'post-condition: authenticated lost UPDATE on phil_org_skills.deleted_at';
  end if;
  if not has_column_privilege('service_role', 'public.phil_org_skills', 'recipe', 'UPDATE') then
    raise exception 'post-condition: service_role lost UPDATE on phil_org_skills.recipe';
  end if;
  if not has_column_privilege('service_role', 'public.phil_org_skills', 'slug', 'UPDATE') then
    raise exception 'post-condition: service_role lost UPDATE on phil_org_skills.slug';
  end if;
end $$;

commit;
