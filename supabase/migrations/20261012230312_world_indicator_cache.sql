-- 20261012230312_world_indicator_cache.sql
--
-- Allocated by: npm run migrations:new -- world_indicator_cache
--
-- WHAT THIS CHANGES. One new table, public.world_indicator_cache: a read-through
-- cache of global social indicators the Discovery Map's World Lens shades the
-- globe with (poverty, children out of school, girls finishing primary school,
-- adult literacy, births per woman). Each row is ONE published number for ONE
-- place and ONE year, keyed (source, code, place_id, year), and carries the
-- publisher's series code, the page a person can open, the row reference the
-- adapter built it from, and when it was fetched. Homelessness never appears
-- here: no global source publishes it, and the verb answers no_source instead.
--
-- WHY A CACHE AND NOT A TABLE OF TRUTH. The numbers belong to the World Bank,
-- UNICEF, the UN and HDX. This table only remembers what they said and when,
-- so the map does not call them on every pan. A row is evidence of a fetch,
-- never a fact Mind Light asserts on its own: the UI and Phil print the
-- source and year beside every value, and a missing row reads "No data yet",
-- never zero.
--
-- TENANCY. None. This is a global public dataset with no organization in it,
-- so it carries no tenant_id. It is grandfathered in
-- scripts/audit/row_contract_allowlist.json with that justification.
--
-- ACCESS. RLS on. anon and authenticated may SELECT (the map is anonymous);
-- neither may write. Writes come only from the Edge function running as
-- service_role, which bypasses RLS. The default ACL grants every new table to
-- anon and authenticated, so the grants are stripped and re-granted one verb
-- at a time, and the file asserts at the end that no browser role holds a
-- write verb.
--
-- Additive only. No row of any existing table is touched.

create table if not exists public.world_indicator_cache (
  id uuid not null default gen_random_uuid(),
  source text not null,
  code text not null,
  place_id text not null,
  year integer not null,
  value double precision not null,
  unit text not null,
  series_code text not null,
  source_url text not null,
  row_ref text not null,
  confidence text,
  fetched_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint world_indicator_cache_pkey primary key (source, code, place_id, year),
  constraint world_indicator_cache_id_key unique (id),
  constraint world_indicator_cache_source_check check (
    source in ('world_bank', 'world_bank_pip', 'unicef', 'un_wpp', 'hdx_hapi')
  ),
  constraint world_indicator_cache_code_check check (
    code in (
      'poverty',
      'children_out_of_school',
      'girls_finishing_primary',
      'adult_literacy',
      'births_per_woman'
    )
  ),
  constraint world_indicator_cache_place_id_check check (place_id ~ '^[A-Z]{2}[0-9A-Z]{1,10}$'),
  constraint world_indicator_cache_year_check check (year between 1950 and 2100),
  constraint world_indicator_cache_row_ref_check check (
    row_ref = source || ':' || series_code || ':' || place_id || ':' || year::text
  )
);

comment on table public.world_indicator_cache is
  'Read-through cache of published global indicators for the Discovery Map World Lens. One row per (source, code, place_id, year). Evidence of a fetch, never a Mind Light assertion. No tenant: global public data.';
comment on column public.world_indicator_cache.row_ref is
  'source:series_code:place_id:year, the reference the receipt line prints.';

create index if not exists world_indicator_cache_code_year_idx
  on public.world_indicator_cache (code, year desc)
  where deleted_at is null;

alter table public.world_indicator_cache enable row level security;

drop policy if exists world_indicator_cache_select_public on public.world_indicator_cache;
create policy world_indicator_cache_select_public on public.world_indicator_cache
  for select to anon, authenticated
  using (deleted_at is null);
comment on policy world_indicator_cache_select_public on public.world_indicator_cache is
  'The World Lens is anonymous. Live cache rows are readable by every browser role; no browser role may write.';

revoke all privileges on public.world_indicator_cache from public, anon, authenticated;
grant select on public.world_indicator_cache to anon, authenticated;

-- Fail closed: a browser role holding a write verb here is a regression of the
-- access rule above, whatever the default ACL does next.
do $$
declare
  v_bad text;
begin
  select string_agg(grantee || ':' || privilege_type, ', ')
    into v_bad
    from information_schema.role_table_grants
   where table_schema = 'public'
     and table_name = 'world_indicator_cache'
     and grantee in ('anon', 'authenticated', 'PUBLIC')
     and privilege_type <> 'SELECT';
  if v_bad is not null then
    raise exception 'world_indicator_cache grants a browser write verb: %', v_bad;
  end if;
  if not exists (
    select 1 from pg_class where oid = 'public.world_indicator_cache'::regclass and relrowsecurity
  ) then
    raise exception 'world_indicator_cache has RLS off';
  end if;
end $$;
