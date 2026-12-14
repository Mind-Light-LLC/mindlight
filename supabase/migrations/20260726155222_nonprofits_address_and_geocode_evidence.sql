-- Address parts and geocode evidence on public.nonprofits.
--
-- Two independent onboarding arms already compute these values and neither can persist them:
--
--   1. The Edge scout (supabase/functions/scout) selects and writes `city`, `state` and
--      `last_scouted_at`. None existed, so PostgREST rejected the statement. The dedup
--      lookup in nonprofitUpsert.buildPotentialExistingQuery discards the error and returns
--      an empty candidate set, which made every upsert an insert, and the post-insert
--      select threw. The scout create path has been inoperable against this schema.
--
--   2. The Python assembler (scripts/agents/orchestrators/enrich_pipeline.py) runs a geo gate
--      that holds a row at status='pending_review' unless the coordinate is on land at city
--      precision or better. DataFoundry.VALID_COLUMNS drops geocode_precision, on_land,
--      geocode_source, city and state on write, so the gate's decision persisted while its
--      evidence did not. field_quality.geocode_weak() therefore always read a null precision
--      and could never re-target a weak geocode, and federated search returned an empty
--      city and state for every Mind Light row.
--
-- Column names mirror public.nonprofit_locations (city, state, postal_code,
-- geocode_precision, geocode_source, geocoded_at) so an HQ row can later be copied into
-- that table without a rename.
--
-- Additive only. No RLS change: policies on public.nonprofits are column-agnostic and the
-- table already has RLS enabled.
--
-- Deliberately NOT included: a unique index on ein_norm. Production currently holds two rows
-- for All Peoples Community Center (ein '952669400' and '95-2669400', same ein_norm) plus six
-- test fixtures whose ein_norm is the empty string. The index has to follow the merge, which
-- is a destructive change requiring human sign-off.

alter table public.nonprofits
  add column if not exists city text,
  add column if not exists state text,
  add column if not exists postal_code text,
  add column if not exists geocode_precision text,
  add column if not exists geocode_source text,
  add column if not exists geocoded_at timestamptz,
  add column if not exists on_land boolean,
  add column if not exists website_confidence double precision,
  add column if not exists logo_quality text,
  add column if not exists last_scouted_at timestamptz;

-- Vocabulary matches PRECISION_RANK in scripts/agents/enrichment/geocode_lib.py. Constrained
-- rather than free text because operating_scale showed what an unvalidated LLM-written enum
-- costs: an off-enum value throws at the DB layer, the error is swallowed by the enrich task,
-- and the org is silently left unenriched.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'nonprofits_geocode_precision_check'
  ) then
    alter table public.nonprofits
      add constraint nonprofits_geocode_precision_check
      check (
        geocode_precision is null
        or geocode_precision in (
          'rooftop', 'point_of_interest', 'street', 'city', 'region', 'country', 'unknown'
        )
      );
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'nonprofits_website_confidence_check'
  ) then
    alter table public.nonprofits
      add constraint nonprofits_website_confidence_check
      check (website_confidence is null or website_confidence between 0 and 1);
  end if;
end $$;

-- Regional onboarding (scout_run --region bay-area --region socal) needs a way to verify that a
-- run actually landed in the target metros. `location` is freeform text, so it cannot be grouped.
create index if not exists idx_nonprofits_state_city
  on public.nonprofits (state, city)
  where state is not null;

-- Non-unique for now. Turns into the unique index once the duplicate merge lands.
create index if not exists idx_nonprofits_ein_norm
  on public.nonprofits (ein_norm)
  where ein_norm is not null and ein_norm <> '';

comment on column public.nonprofits.city is
  'Locality of the headquarters. Mirrors nonprofit_locations.city.';
comment on column public.nonprofits.state is
  'Two-letter state or province code for the headquarters. Mirrors nonprofit_locations.state.';
comment on column public.nonprofits.postal_code is
  'Postal code of the headquarters. Mirrors nonprofit_locations.postal_code.';
comment on column public.nonprofits.geocode_precision is
  'How exact latitude/longitude is. See PRECISION_RANK in scripts/agents/enrichment/geocode_lib.py. The publish gate floor is city.';
comment on column public.nonprofits.geocode_source is
  'Which geocoder produced the coordinate (for example mapbox, google). A coordinate with no verifiable source must never publish.';
comment on column public.nonprofits.geocoded_at is
  'When the coordinate was last resolved.';
comment on column public.nonprofits.on_land is
  'False when the coordinate falls in water. Null means unknown, which does not by itself block publishing.';
comment on column public.nonprofits.website_confidence is
  'Match confidence from scripts/agents/enrichment/website_match.py, 0 to 1. Below 0.72 counts as weak.';
comment on column public.nonprofits.logo_quality is
  'Provenance of logo_url (for example official, favicon_fallback, none). Distinguishes a real mark from a generated placeholder.';
comment on column public.nonprofits.last_scouted_at is
  'When the Edge scout last wrote this row.';
