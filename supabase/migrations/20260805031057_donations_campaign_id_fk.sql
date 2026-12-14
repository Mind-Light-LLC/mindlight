-- 20260805031057_donations_campaign_id_fk.sql
--
-- Allocated by: npm run migrations:new -- donations_campaign_id_fk
--
-- Give donations a REAL campaign relation.
--
-- Today `donations.campaign` is free `text`. Verified against prod 2026-08-04:
-- 161 of 211 donations carry a value across 4 distinct strings, and NONE of them
-- matches any row in `campaigns`. So $120,100 of real gifts is attributed to
-- campaigns that do not exist as records, and no campaign total can be derived
-- from gifts at all.
--
--   donations.campaign -> Year-end appeal, Every Block Greener, Fall Benefit,
--                         Sustainer program
--   campaigns.name     -> Back-to-School Supply Drive, Community Impact Fund
--                         2026, Spring Gala, Test Persistence Campaign
--
-- ADDITIVE AND NON-DESTRUCTIVE ON PURPOSE. The text column is KEPT, not dropped
-- and not renamed. It is the only record of what those 161 gifts were labelled,
-- and four of those labels correspond to no campaign anyone could recreate from
-- memory. Dropping it destroys the evidence needed to decide whether those
-- campaigns should exist. A later migration may retire it once every row is
-- either matched or deliberately written off.
--
-- The backfill matches EXACT, case-insensitive, trimmed name within the same org.
-- It is expected to match ZERO rows today. That is not a failure, it is the
-- finding made durable: running it proves the overlap rather than asserting it.

alter table public.donations
  add column if not exists campaign_id uuid references public.campaigns (id) on delete set null;

comment on column public.donations.campaign_id is
  'FK to campaigns. Authoritative. `campaign` (text) is retained history only.';

comment on column public.donations.campaign is
  'LEGACY free-text campaign label. Not authoritative and may name a campaign with no row. Read campaign_id instead. Retained as evidence for unmatched gifts.';

-- Org-scoped, so two organisations may reuse a campaign name without cross-linking.
update public.donations d
set campaign_id = c.id
from public.campaigns c
where d.campaign_id is null
  and d.campaign is not null
  and c.nonprofit_id = d.nonprofit_id
  and lower(btrim(c.name)) = lower(btrim(d.campaign));

create index if not exists donations_campaign_id_idx
  on public.donations (campaign_id)
  where campaign_id is not null;

-- REVIEW NOTE, deliberately not automated.
--
-- After applying, this reports what is still unattributed:
--
--   select coalesce(campaign, '(none)') as label, count(*) as gifts,
--          sum(amount) as total, count(campaign_id) as matched
--   from public.donations group by 1 order by 3 desc;
--
-- Every row with `campaign is not null and campaign_id is null` is a human
-- decision: create the missing campaign and re-run the match, or accept the gift
-- as unattributed. A fuzzy match would silently attach real money to the wrong
-- campaign, which is worse than leaving it visibly unattributed.
