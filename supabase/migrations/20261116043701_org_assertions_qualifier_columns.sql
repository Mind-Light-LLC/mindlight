-- 20261116043701_org_assertions_qualifier_columns.sql
--
-- Allocated by: npm run migrations:new -- org_assertions_qualifier_columns
--
-- Adds stored generated columns base_field_key and qualifier_key to
-- public.org_assertions, plus a covering partial index for querying active
-- assertions by (nonprofit_id, base_field_key, qualifier_key).
--
-- Why: org_assertions stores point-in-time and multi-value facts using
-- field_key values of the form "<base_field_key>@<qualifier_key>" (or bare
-- "<base_field_key>" for singleton facts). Materializing these two stored
-- generated columns allows indexed prefix lookups and group queries without
-- splitting field_key at query time, while keeping uq_org_assertions_live_winner
-- and existing RLS/privileges untouched.
--
-- Additive only: no table drops, no column drops, no data backfills, and no
-- changes to RLS policies or born-closed table grants.

begin;

alter table public.org_assertions
  add column if not exists base_field_key text
  generated always as (
    case
      when position('@' in field_key) > 0 then substring(field_key from 1 for position('@' in field_key) - 1)
      else field_key
    end
  ) stored;

alter table public.org_assertions
  add column if not exists qualifier_key text
  generated always as (
    case
      when position('@' in field_key) > 0 then substring(field_key from position('@' in field_key) + 1)
      else ''
    end
  ) stored;

comment on column public.org_assertions.base_field_key is
  'Canonical attribute key preceding optional @qualifier in field_key (for example financials.total_revenue or identity.social_account).';

comment on column public.org_assertions.qualifier_key is
  'Point-in-time fiscal period, jurisdiction, or multi-value item qualifier following @ in field_key (empty string for singleton facts).';

create index if not exists idx_org_assertions_base_field_qualifier
  on public.org_assertions (nonprofit_id, base_field_key, qualifier_key)
  where valid_to is null and deleted_at is null;

commit;
