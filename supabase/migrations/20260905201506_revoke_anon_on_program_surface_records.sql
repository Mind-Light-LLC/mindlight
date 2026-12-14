-- Revoke the born-open grants on public.program_surface_records.
--
-- Why this exists
--   Every new relation in public is born granted to anon and authenticated by
--   the default ACL (introspected 2026-09-05: anon=rxtm, authenticated=arwdDxtm,
--   plus a supabase_admin-owned entry granting anon arwdDxtm). The migration
--   that created program_surface_records (20260702120000) enabled RLS and wrote
--   membership policies TO authenticated, but never revoked the default grants,
--   so anon still holds SELECT, INSERT, UPDATE and DELETE on the table.
--   Verified live 2026-09-05: anon sel/ins/upd/del true/true/true/true, RLS on,
--   zero policies addressed to anon or public.
--
--   Nothing is reachable today: RLS is on and every policy is TO authenticated
--   and keyed on auth.uid(), so an anonymous session matches no policy and
--   reads and writes nothing. The grant is decoration, but it is the kind of
--   decoration that turns into a hole the day someone adds a permissive policy
--   or disables RLS to debug. The revoke makes the grant layer say what the
--   policy layer already means.
--
--   Found while attesting the case management spine (the same default ACL is
--   why that migration revokes on creation), carried here as its own cell.
--
-- Additive in effect (narrows only). authenticated keeps its grants; the
-- policies remain the authority for what a member may do.

begin;

revoke all on public.program_surface_records from anon;
revoke all on public.program_surface_records from public;

comment on table public.program_surface_records is
  'Per-module rows behind the declarative program surfaces (workspace_config.program_surface_v1). RLS on, policies TO authenticated by org membership; anon and public revoked 2026-09-05 (born-open default ACL).';

commit;
