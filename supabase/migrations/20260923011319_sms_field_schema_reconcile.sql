-- 20260923011319_sms_field_schema_reconcile.sql
--
-- Allocated by: npm run migrations:new -- sms-field-schema-reconcile
--
-- Reconciles two schema facts the SMS and field-worker paths depend on, found
-- while wiring Phil over SMS and WhatsApp (decided 2026-09-22). Both were read
-- LIVE on 2026-09-22; the attestation is in
-- .claude/plans/2026-09-22-sms-field-schema-reconcile/schema-attestation.md.
--
-- 1. program_field_channels.module_type accepts 'outcome_report'.
--    The live CHECK (program_field_channels_module_type_check, created by
--    20260710140000_program_field_channels.sql) allows only inventory_catalog,
--    field_sites, volunteer_shifts, kpi_strip and quick_links. The field outcome
--    proposal branch (mms-inventory/lib/fieldInbound.ts, reviewed in
--    field-proposal-review) runs only for an enrollment whose module_type is
--    'outcome_report', which the CHECK refuses, so that branch cannot run in
--    production. The constraint is replaced by a strictly wider one: every row
--    valid before is valid after, so nothing is rejected and no data changes.
--
-- 2. One verified phone belongs to one profile.
--    profiles.phone had no uniqueness, and sms-gateway / phil-v3 resolve an
--    inbound sender by `phone = <from> and phone_verified_at is not null`. Two
--    profiles verifying one number make that identity ambiguous. A partial
--    unique index on the digits-and-plus form of the phone, over verified rows
--    only, makes the second claim fail. Live count of duplicate verified phones
--    on 2026-09-22: 0, so the index builds without touching any row. Unverified
--    rows (the legacy free-text display use of `phone`) are unaffected.
--
-- Additive only. No table, column, policy or grant changes; no function is
-- created, so nothing is born granted to anon. An index needs no grant.

begin;

alter table public.program_field_channels
  drop constraint if exists program_field_channels_module_type_check;

alter table public.program_field_channels
  add constraint program_field_channels_module_type_check
  check (module_type is null or module_type in (
    'inventory_catalog',
    'field_sites',
    'volunteer_shifts',
    'kpi_strip',
    'quick_links',
    'outcome_report'
  ));

create unique index if not exists uq_profiles_verified_phone
  on public.profiles (regexp_replace(phone, '[^0-9+]', '', 'g'))
  where phone_verified_at is not null and phone is not null;

comment on index public.uq_profiles_verified_phone is
  'One verified phone per profile. SMS identity resolves by verified phone, so a shared number would be ambiguous. verify-phone reports a duplicate as a clear error.';

commit;
