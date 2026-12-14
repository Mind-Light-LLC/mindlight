-- 20260805031058_campaign_restriction_model.sql
--
-- Allocated by: npm run migrations:new -- campaign_restriction_model
--
-- Make restriction a fact instead of an inference from NULL.
--
-- `campaigns.program_id IS NULL` currently means TWO opposite things:
--   1. nobody has linked this campaign to a program yet, and
--   2. this campaign is unrestricted ON PURPOSE.
--
-- That ambiguity is not hypothetical. Of the four live campaigns, exactly one is
-- genuinely program-restricted (Back-to-School Supply Drive). "Community Impact
-- Fund 2026" and "Spring Gala" are general operating: a fund and a gala support
-- the ORGANISATION, not a single program. Under the current model they are
-- indistinguishable from an oversight, so any prompt to "finish linking your
-- campaigns" would be nagging the user to record something false.
--
-- This matters beyond the UI. Restricted funds carry a legal obligation to spend
-- within the restriction; unrestricted ones do not. A schema that cannot tell
-- them apart cannot support fund accounting later.
--
-- Additive. Existing rows are classified by evidence, not guessed: a campaign
-- with a program link is `program`, everything else becomes `unspecified`, which
-- is honestly "nobody has said yet" rather than a silent claim of unrestricted.

do $$
begin
  if not exists (select 1 from pg_type where typname = 'campaign_restriction') then
    create type public.campaign_restriction as enum (
      -- Supports the organisation generally. A gala, an annual fund, operating support.
      'unrestricted',
      -- Restricted to the linked program. `program_id` must be set.
      'program',
      -- Restricted to a named fund that is not a program (endowment, capital, scholarship).
      'fund',
      -- Nobody has stated it. The honest default for existing rows; NOT a claim.
      'unspecified'
    );
  end if;
end
$$;

alter table public.campaigns
  add column if not exists restriction public.campaign_restriction
    not null default 'unspecified';

alter table public.campaigns
  add column if not exists restricted_fund_name text;

comment on column public.campaigns.restriction is
  'Whether gifts are restricted, and to what. `unspecified` means unstated, never unrestricted.';

comment on column public.campaigns.restricted_fund_name is
  'Fund name when restriction = fund. Null otherwise.';

-- Classify from what is already true. Only a real program link is evidence.
update public.campaigns
set restriction = 'program'
where restriction = 'unspecified'
  and coalesce(program_id, linked_program_id) is not null;

-- Integrity: `program` must name a program, and only `fund` may name a fund.
-- NOT VALID so the constraint governs new and updated rows without failing the
-- migration on any pre-existing row that violates it. Validate separately once
-- the report below is clean.
alter table public.campaigns
  drop constraint if exists campaigns_restriction_coherent;

alter table public.campaigns
  add constraint campaigns_restriction_coherent check (
    (restriction <> 'program' or coalesce(program_id, linked_program_id) is not null)
    and (restriction = 'fund' or restricted_fund_name is null)
  ) not valid;

-- REVIEW NOTE. Before `validate constraint campaigns_restriction_coherent`, this
-- must return zero rows:
--
--   select id, name, restriction, program_id, linked_program_id, restricted_fund_name
--   from public.campaigns
--   where (restriction = 'program' and coalesce(program_id, linked_program_id) is null)
--      or (restriction <> 'fund' and restricted_fund_name is not null);
--
-- Setting the two general campaigns to 'unrestricted' is a JUDGEMENT about donor
-- intent, so it is left to a person rather than assumed here.
