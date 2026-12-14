-- 20260915154210_nonprofit_report_standards.sql
--
-- Allocated by: npm run migrations:new -- nonprofit_report_standards
--
-- Report standards (T398). On 2026-09-15 Dishant decided where the letterhead
-- lives: "settings should have the standards setting like the logo, address,
-- and other basic information that lives on each reporting document". The
-- letterhead itself (logo_url, name, ein, mailing_address, city, state,
-- postal_code, phone, website_url, theme_color, fiscal_year_start_month) is
-- already on public.nonprofits, verified against production before this file
-- was written (see .claude/plans/report-standards/schema-attestation.md).
-- What did not exist anywhere was the set of defaults every exported report
-- reads and no single column holds: who prepares, reviews and signs, which
-- footer and disclosure lines print, the page size. Those are one small bag.
--
-- ADDS, additive only: public.nonprofits.report_standards jsonb, not null,
-- default '{}'. The shape is owned by src/lib/export/reportStandards.ts
-- (parseReportStandards drops anything it does not know), so the column never
-- carries a claim the client did not write. Nothing dropped, altered or
-- backfilled.
--
-- GRANTS. anon reads public.nonprofits through a column-level allowlist (276
-- columns on 2026-09-15, table-level only REFERENCES and TRIGGER), so a new
-- column is unreadable to anon unless it is granted, and this one is not.
-- authenticated holds table-level SELECT and UPDATE, so members read and write
-- it under the existing row policies. The public projection
-- (nonprofitPublicColumns.ts) is an allowlist too; this column is not on it.
-- The revoke below is belt and braces against a future table-level grant.

alter table public.nonprofits
  add column if not exists report_standards jsonb not null default '{}'::jsonb;

comment on column public.nonprofits.report_standards is
  'Settings > Organization > Report standards (T398): defaults every exported report reads. Preparer, reviewer and signer, footer and disclosure choices, page size. Shape owned by src/lib/export/reportStandards.ts; unknown keys are dropped on read. The letterhead fields themselves are the existing columns (logo_url, ein, mailing_address, city, state, postal_code, phone, website_url, theme_color).';

revoke select (report_standards) on public.nonprofits from anon;
