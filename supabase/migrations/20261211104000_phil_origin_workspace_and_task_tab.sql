-- Additive columns for workspace-colored Phil chat history and floating
-- semicircle activity rail (D-2026-10-06b: additive, idempotent, zero RLS change).
--
-- 1. public.assistant_conversations.origin_workspace_tab:
--    Locks the root workspace tab where the user started the conversation
--    (e.g. 'grants', 'financials', 'donors', 'programs') so the thread keeps a
--    stable workspace accent circle in history without chasing later navigation.
-- 2. public.phil_agent_tasks.workspace_tab:
--    Records the root workspace tab for each background/long-running task so
--    the floating vertical rail and semicircle arc can tint progress rings
--    directly via accentForTab().

alter table if exists public.assistant_conversations
  add column if not exists origin_workspace_tab text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'assistant_conversations_origin_workspace_tab_shape'
  ) then
    alter table public.assistant_conversations
      add constraint assistant_conversations_origin_workspace_tab_shape
      check (
        origin_workspace_tab is null
        or origin_workspace_tab ~ '^[a-z0-9][a-z0-9_-]{0,39}$'
      );
  end if;
end $$;

comment on column public.assistant_conversations.origin_workspace_tab is
  'Root workspace tab id where the conversation was enacted; locks the thread accent circle.';

alter table if exists public.phil_agent_tasks
  add column if not exists workspace_tab text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'phil_agent_tasks_workspace_tab_shape'
  ) then
    alter table public.phil_agent_tasks
      add constraint phil_agent_tasks_workspace_tab_shape
      check (
        workspace_tab is null
        or workspace_tab ~ '^[a-z0-9][a-z0-9_-]{0,39}$'
      );
  end if;
end $$;

comment on column public.phil_agent_tasks.workspace_tab is
  'Root workspace tab id for this background task; tints its progress ring in the floating activity rail.';
