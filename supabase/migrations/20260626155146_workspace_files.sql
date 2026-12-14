-- workspace_files: the general working-file store behind the discipline-organized
-- workspace Library. Distinct from nonprofit_media_center (which is the public
-- video-portal media center, gated to feature:video_portal); these are internal
-- working files available to any org member. Each file is auto-filed into a
-- discipline and folder (see src/lib/disciplines.ts); discipline and folder are
-- nullable so an unclassified upload sits "unfiled" until placed. The bytes live in
-- the existing private nonprofit-assets bucket; this table is the metadata index.
-- No donor, payment, or PII data.
--
-- Row contract: tenant_id mirrors nonprofit_id (text scope, matching the org-owned
-- schema), soft-delete via deleted_at, connector dedupe via source_system +
-- source_record_id. RLS is org-membership scoped with inline nonprofit_team
-- subqueries (no SECURITY DEFINER helper in the policy body) to avoid the
-- anon-execute-grant regression. Anonymous users get no access.

create table if not exists public.workspace_files (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  title text not null,
  storage_bucket text not null default 'nonprofit-assets',
  storage_path text not null,
  public_url text,
  mime_type text,
  file_size_bytes bigint,
  discipline text check (discipline in ('development', 'finances', 'programs')),
  folder text,
  uploaded_by uuid references auth.users(id) on delete set null,
  source_system text not null default 'mindlight',
  source_record_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists idx_workspace_files_nonprofit
  on public.workspace_files (nonprofit_id, discipline, folder);
create index if not exists idx_workspace_files_recent
  on public.workspace_files (nonprofit_id, created_at desc);

alter table public.workspace_files enable row level security;

-- Read: any member of the org may read its files.
create policy "Team can read workspace files"
  on public.workspace_files
  for select
  to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );

-- Insert: a member adds files to their own org.
create policy "Team can add workspace files"
  on public.workspace_files
  for insert
  to authenticated
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );

-- Update: a member may re-file, rename, or soft-delete within their org.
create policy "Team can update workspace files"
  on public.workspace_files
  for update
  to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  )
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );

create trigger set_workspace_files_updated_at
  before update on public.workspace_files
  for each row
  execute function public.update_updated_at_column();
