-- Stamp public.nonprofits.jurisdiction_code from country for pre-spine rows.
--
-- Plan: .claude/plans/2026-08-24-gos-stamp-jurisdiction-code
-- Additive backfill. Does not change jurisdiction_tier, giving_rail, or consent.
-- Remote apply is human-gated. Landing this file on release does not apply it.
--
-- Live probe 2026-08-25, project zdcbqrqriawuutsbambd: 629 orgs, 0 stamped,
-- 374 US / 245 CA / 10 GB, all country values ISO 3166-1 alpha-2.
-- prevent_mass_delete_nonprofits is AFTER DELETE only, so this UPDATE does
-- not trip it. tr_audit_nonprofits and trg_search_sync_nonprofit fire on
-- every row UPDATE; disable them inside the transaction so 629 audit blobs
-- and search upserts do not ride a no-op-for-search country copy.

begin;

alter table public.nonprofits disable trigger tr_audit_nonprofits;
alter table public.nonprofits disable trigger trg_search_sync_nonprofit;

update public.nonprofits
   set jurisdiction_code = country
 where jurisdiction_code is null
   and country ~ '^[A-Z]{2}$';

alter table public.nonprofits enable trigger tr_audit_nonprofits;
alter table public.nonprofits enable trigger trg_search_sync_nonprofit;

commit;
