-- 20261210024420_agent_tasks_realtime.sql
--
-- Phil background tasks: publish public.phil_agent_tasks to realtime.
--
-- WHY
-- A background task runs after the chat closes, and the running tray (cell C4) shows its
-- progress and lets the person press Stop. Without membership in the `supabase_realtime`
-- publication a client subscription is accepted and then never fires, so the tray would look
-- live and sit still. 20261210021833_agent_tasks.sql created the table and did not do this.
--
-- SECURITY
-- Realtime does NOT bypass RLS. A subscriber receives a change only when the table's SELECT
-- policy `phil_agent_tasks_select_own` admits them: their own rows, in an org where they hold
-- an active seat. Adding the table here grants no read a direct select did not already allow.
--
-- Replica identity stays DEFAULT: the tray needs the NEW row only.
--
-- Additive and idempotent. Nothing is dropped or altered.

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'phil_agent_tasks'
    )
  then
    alter publication supabase_realtime add table public.phil_agent_tasks;
  end if;
end
$$;
