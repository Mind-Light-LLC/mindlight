-- file ingest: publish extraction rows to realtime
--
-- WHY
-- Extraction and derivation happen after the upload dialog closes, so the only
-- honest way to tell the user what came back is to push it. Without membership
-- in the `supabase_realtime` publication a client subscription is accepted and
-- then simply never fires, which is the worst shape of failure here: the card
-- would look implemented and be silent forever.
--
-- The spine migration (20260811153115) created the table and did not do this,
-- because nothing subscribed yet. This is the missing half.
--
-- SECURITY
-- Realtime does NOT bypass RLS. A subscriber receives a change only if the
-- table's SELECT policy admits them, and that policy is the same membership
-- predicate `workspace_files` uses:
--   nonprofit_id in (select nonprofit_id from nonprofit_team
--                    where profile_id = (select auth.uid()))
-- So an org only ever sees its own extractions, and adding the table here grants
-- no read that a direct select did not already allow.
--
-- Replica identity is deliberately left at DEFAULT. The card needs the NEW row
-- only; FULL would ship the previous version of every row, which for this table
-- means a second copy of the extracted document text on every update.
--
-- Additive and idempotent. Nothing is dropped or altered.

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'workspace_file_extractions'
  ) then
    alter publication supabase_realtime add table public.workspace_file_extractions;
  end if;
end
$$;
