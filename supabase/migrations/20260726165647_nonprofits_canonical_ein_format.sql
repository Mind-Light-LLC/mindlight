-- Canonical EIN storage format: XX-XXXXXXX.
--
-- The two onboarding arms disagreed on how to spell an EIN. The Python assembler stored nine
-- bare digits (data_foundry zero-padded and stripped separators) while the Edge scout stored
-- the hyphenated form via formatEin. An exact match on the ein column could therefore never
-- see the other arm's rows, and the same organization was onboarded twice. All Peoples
-- Community Center is in production twice for precisely this reason, as '952669400' and
-- '95-2669400'.
--
-- Hyphenated is the surviving format: it is how the IRS presents an EIN, and it is what the
-- Edge scout and the create-account EIN affiliation path already write.
--
-- Comparison continues to run through ein_norm (GENERATED ALWAYS as the digits of ein), so
-- rows written before the formats converged still resolve correctly. This migration governs
-- how the value is stored, not how it is matched.
--
-- Scope note: scripts/agents/orchestrators/international_intake.py deliberately reuses the ein
-- column for non-US registration identifiers (UK charity numbers, Canadian business numbers),
-- which do not share the US shape. The constraint below is therefore scoped to US rows. A row
-- with a null country is treated as US, which is correct for the legacy rows that predate the
-- country column.

-- PREREQUISITE: the duplicate merge must land first.
--
-- public.nonprofits carries UNIQUE (ein). That constraint is why the format split produced a
-- duplicate rather than being caught: two spellings of one EIN are two distinct values, so the
-- unique index never fired. Converging the spellings therefore collides on any EIN that is
-- already present in both forms, and the raw failure is an opaque 23505. This guard names the
-- offending organizations instead.
do $$
declare
  collisions text;
begin
  select string_agg(distinct ein_norm, ', ')
  into collisions
  from public.nonprofits
  where ein_norm is not null
    and ein_norm <> ''
    and coalesce(country, 'US') = 'US'
  group by ein_norm
  having count(*) > 1;

  if collisions is not null then
    raise exception using
      errcode = 'raise_exception',
      message = 'Cannot converge EIN format: duplicate rows share an ein_norm (' || collisions || ')',
      hint = 'Merge the duplicate nonprofit rows first, then re-run this migration.';
  end if;
end $$;

-- Backfill. Small and bounded: at time of writing, 6 of 12 rows carry an EIN and 4 are in the
-- bare-digit form. ein_norm is generated, so it already holds the digits for every row.
update public.nonprofits
set ein = left(ein_norm, 2) || '-' || right(ein_norm, 7)
where ein is not null
  and coalesce(country, 'US') = 'US'
  and length(ein_norm) = 9
  and ein !~ '^[0-9]{2}-[0-9]{7}$';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'nonprofits_ein_storage_format_check'
  ) then
    alter table public.nonprofits
      add constraint nonprofits_ein_storage_format_check
      check (
        ein is null
        or coalesce(country, 'US') <> 'US'
        or ein ~ '^[0-9]{2}-[0-9]{7}$'
      );
  end if;
end $$;

comment on column public.nonprofits.ein is
  'US Employer Identification Number, stored as XX-XXXXXXX. Match on ein_norm (digits only), never on this column directly. Non-US rows reuse this column for their own registration identifier and are exempt from the format check.';
