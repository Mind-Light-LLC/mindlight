-- nonprofit_member_tasks: employee-to-employee task posting, surfaced in the
-- recipient's Home "Needs you" inbox. Rows are created only through the governed
-- member-task-assign work item (phil_work_items) and linked back via work_item_id.
--
-- RLS is org-membership scoped and targets authenticated only, using inline
-- nonprofit_team subqueries (no SECURITY DEFINER helper in the policy body) to
-- avoid the anon-execute-grant regression. Anonymous users get no access.
-- This table holds internal task text only (no donor, payment, or PII data).

create table if not exists public.nonprofit_member_tasks (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null,
  assigner_profile_id uuid not null,
  assignee_profile_id uuid not null,
  title text not null,
  body text,
  status text not null default 'open' check (status in ('open', 'in_progress', 'done', 'cancelled')),
  source text not null default 'teammate' check (source in ('teammate')),
  work_item_id uuid,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  completed_at timestamptz
);

create index if not exists idx_nonprofit_member_tasks_assignee
  on public.nonprofit_member_tasks (nonprofit_id, assignee_profile_id, status);
create index if not exists idx_nonprofit_member_tasks_recent
  on public.nonprofit_member_tasks (nonprofit_id, status, created_at desc);

alter table public.nonprofit_member_tasks enable row level security;

-- Read: any member of the org may read its member tasks.
create policy "Team can read member tasks"
  on public.nonprofit_member_tasks
  for select
  to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );

-- Insert: an org member posts as themselves (assigner = auth.uid()) to a teammate
-- who is also a member of the same org.
create policy "Team can post member tasks"
  on public.nonprofit_member_tasks
  for insert
  to authenticated
  with check (
    assigner_profile_id = auth.uid()
    and nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
    and assignee_profile_id in (
      select nonprofit_team.profile_id
      from public.nonprofit_team
      where nonprofit_team.nonprofit_id = nonprofit_member_tasks.nonprofit_id
    )
  );

-- Update: assigner or assignee within the org may advance status.
create policy "Assigner or assignee can update member tasks"
  on public.nonprofit_member_tasks
  for update
  to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
    and (assigner_profile_id = auth.uid() or assignee_profile_id = auth.uid())
  )
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );

create trigger set_nonprofit_member_tasks_updated_at
  before update on public.nonprofit_member_tasks
  for each row
  execute function public.update_updated_at_column();
