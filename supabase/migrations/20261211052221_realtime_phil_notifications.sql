-- 20261211052221_realtime_phil_notifications.sql
--
-- Unified Notification Bus (Phase 1): publish public.phil_notifications to realtime.
--
-- WHY
-- Phil background jobs, governed action updates, and proactive alerts write rows to
-- `public.phil_notifications`. Without membership in the `supabase_realtime`
-- publication, the workspace realtime bus (`src/lib/realtime/workspaceTables.ts`)
-- receives no postgres_changes events and `usePhilInbox` must wait for its 30s
-- polling interval. Adding `public.phil_notifications` here delivers notices
-- to the signed-in user's inbox and toast immediately while keeping the 30s poll
-- as a resilience backstop.
--
-- SECURITY
-- Realtime does NOT bypass RLS. A subscriber receives a change only when the
-- table's SELECT policy (`phil_notifications_select_own`) admits them: their own
-- non-deleted rows (`user_id = auth.uid()`) in an organization where they hold
-- an active seat. Adding the table here grants no read a direct select did not
-- already allow.
--
-- Replica identity stays DEFAULT: the workspace bus invalidates the TanStack Query
-- key (`['workspace', nonprofitId, 'philInbox']`) and reloads via RLS-protected
-- SELECT.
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
        and tablename = 'phil_notifications'
    )
  then
    alter publication supabase_realtime add table public.phil_notifications;
  end if;
end
$$;
