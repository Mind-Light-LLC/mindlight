-- Close the cross-tenant sign-off forgery at the DB layer (defense in depth).
--
-- Context. `grant_approval_events.application_id` is a SINGLE-COLUMN foreign key
-- (`references public.nonprofit_grant_applications(id) on delete cascade`), so it
-- proves only that the application EXISTS, not that the event's `nonprofit_id`
-- agrees with the application's `nonprofit_id`. The hardened insert RLS policy
-- (20260721143000_governance_approver_enforcement.sql) checks the row's OWN
-- `nonprofit_id` against the caller's team membership, but never ties
-- `application_id` to that `nonprofit_id`. The events table is append-only with
-- NO update and NO delete RLS policy (default-deny), so a mismatched row is
-- permanent: once written, no RLS user can correct or remove it. The Edge
-- `grant_approval` action/port now enforce the pair in code (the primary
-- fix), but the E1 browser path writes under RLS through the same insert
-- policy and is un-flagged in production today, so an attacker holding the
-- UUID of another nonprofit's application can still insert a permanent
-- `(application_id=other-org-app, nonprofit_id=my-org)` row from the browser.
--
-- This migration closes the DB layer so a mismatched pair fails the insert
-- with a 23503 foreign_key_violation REGARDLESS of which path wrote it (Edge
-- service-role OR RLS browser insert). It mirrors the established composite-FK
-- pattern from 20261006180500_awarded_grant_application_id.sql, which already
-- ties `nonprofit_grants.(grant_application_id, nonprofit_id)` to
-- `nonprofit_grant_applications.(id, nonprofit_id)`.
--
-- Why this is safe to apply with no data backfill. `id` is already the primary
-- key of `nonprofit_grant_applications`, so `(id, nonprofit_id)` is trivially
-- unique; the unique index creation in step (1) is logically a no-op (idempotent
-- via `if not exists`, already created by the awarded-grant migration). The
-- composite FK in step (2) cannot reject any existing event row whose
-- application already matches its `nonprofit_id`, which is every legitimate
-- row that was ever writable: the only paths that ever wrote an event row
-- (sibling grant ports, the action/port, the E1 browser form) all scoped by
-- both ids or ran the ownership check; the bug this migration closes is exactly
-- that the constraint did not enforce what the code intended. A pre-existing
-- mismatched (forged) row would fail validation LOUD at apply time; the
-- linked report's investigation reports none have been observed (the
-- corruption is invisible to single-org members and to bug-report channels).
--
-- No donor, payment, or PII data is touched.

-- (1) The referenced side. PostgreSQL requires the referenced column set to be
-- a PRIMARY KEY or UNIQUE constraint before a composite FK can reference it;
-- `id` alone is the PK and does not satisfy that for a composite FK on
-- `(id, nonprofit_id)`. The unique index already exists (created by
-- 20261006180500_awarded_grant_application_id.sql), so this statement is an
-- idempotent no-op in any current schema; it is restated here so this migration
-- is self-contained and the FK below is guaranteed to find its referenced
-- unique index regardless of whether the awarded-grant migration has been
-- applied to the target environment. Adding a unique index that is logically
-- implied by an existing PK never rejects any row.
create unique index if not exists nonprofit_grant_applications_id_nonprofit_key
  on public.nonprofit_grant_applications (id, nonprofit_id);

-- (2) Replace the single-column FK with the composite FK. The composite FK
-- STRICTLY subsumes the original: it implies the application exists (the
-- original guarantee) AND that the event's `nonprofit_id` agrees with the
-- application's `nonprofit_id` (the new guarantee), so dropping the original
-- loses nothing. `on delete cascade` is preserved, so deleting an application
-- still cascades to its events. The constraint is named explicitly so a future
-- migration can drop it by name without relying on PostgreSQL's auto-naming.
alter table public.grant_approval_events
  drop constraint if exists grant_approval_events_application_id_fkey,
  drop constraint if exists grant_approval_events_application_nonprofit_fkey,
  add constraint grant_approval_events_application_nonprofit_fkey
    foreign key (application_id, nonprofit_id)
    references public.nonprofit_grant_applications (id, nonprofit_id)
    on delete cascade;
