-- 20260805151411_fiscal_year_start_month.sql
--
-- Fiscal year start month, so LYBUNT and SYBUNT can mean what they mean.
--
-- LYBUNT ("last year but unfortunately not this") and SYBUNT ("some year but
-- unfortunately not this") are the two segments every development director
-- already knows from Raiser's Edge. Both are defined against the organization's
-- FISCAL year, not a rolling 365-day window and not necessarily the calendar
-- year. A food bank on a July-June year asking for LYBUNT in September means
-- "gave in the year that ended in June, nothing since". A rolling window answers
-- a different question, and answers it wrong without saying so.
--
-- `nonprofits.fiscal_year` already exists and CANNOT serve this. It is an
-- integer holding a year (2023, 2024, mostly null): it records which year a
-- figure came from, not where the year starts. Reusing it would mean inferring a
-- boundary from a value that does not carry one.
--
-- Default 1 is the calendar year. That is correct for most small orgs and is the
-- honest default for every existing row: we do not know their fiscal year, and
-- January is the assumption they would make themselves. An org on another year
-- sets it, and the segment states which fiscal year it was computed against, so
-- a wrong default is visible on screen rather than silent in a number.
--
-- Additive: one nullable-free column with a default, plus a CHECK. No backfill,
-- no drop, no destructive alter.

begin;

alter table public.nonprofits
  add column if not exists fiscal_year_start_month smallint not null default 1;

alter table public.nonprofits
  drop constraint if exists nonprofits_fiscal_year_start_month_check;

alter table public.nonprofits
  add constraint nonprofits_fiscal_year_start_month_check
  check (fiscal_year_start_month between 1 and 12);

comment on column public.nonprofits.fiscal_year_start_month is
  'Month (1-12) the fiscal year begins. 1 = calendar year. Drives LYBUNT/SYBUNT and fiscal-year reporting. Distinct from fiscal_year, which is a year label carrying no boundary.';

commit;
