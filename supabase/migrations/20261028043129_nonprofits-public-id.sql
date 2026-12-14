-- 20261028043129_nonprofits-public-id.sql
--
-- Allocated by: npm run migrations:new -- nonprofits-public-id
-- (the allocator slugified the name to nonprofits_public_id; the file carries the
-- hyphenated slug so it sits inside the cell's claimed path glob. Only the 14-digit
-- version is the ledger key.)
--
-- Workspace reshape, wave 0 cell D: one dashboard door, uuid first, legacy text second.
--
-- public.nonprofits.id is TEXT (a slug or legacy id) and is the primary key. About 107
-- nonprofit_id columns, roughly 860 policy mentions, the edge functions and every storage
-- path key on that text, so the key does NOT change (decision 2026-10-27: "add a nonprofits
-- uuid alias and make the one dashboard door resolve uuid first, legacy text second. Keep
-- the foreign keys as text for now").
--
-- This adds public_id, a uuid alias for the public dashboard door (/dashboard/:id). The
-- client resolves a uuid-shaped :id to the text id through this column, then runs the
-- unchanged membership check. Text ids keep working exactly as before.
--
-- Additive and idempotent: ADD COLUMN IF NOT EXISTS with a default backfills the 631 live
-- rows in one rewrite; CREATE UNIQUE INDEX IF NOT EXISTS; COMMENT. No drop, no data change,
-- no policy change.
--
-- Grants: none written. Attested on 2026-10-28 (see
-- .claude/plans/2026-10-27-reshape-d-doors/schema-attestation.md): anon holds column-level
-- SELECT on an allowlist of nonprofits columns and no table-level SELECT, so public_id is
-- not anon-readable after this migration. authenticated holds table-level SELECT, which is
-- the surface the signed-in door lookup uses. gen_random_uuid() lives in pg_catalog on
-- PostgreSQL 17, so no extension is needed.

alter table public.nonprofits
  add column if not exists public_id uuid not null default gen_random_uuid();

create unique index if not exists nonprofits_public_id_unique
  on public.nonprofits using btree (public_id);

comment on column public.nonprofits.public_id is
  'Public door alias for /dashboard/:id (uuid). id stays the primary key and the foreign key target; this column is only resolved to id by the dashboard door.';
